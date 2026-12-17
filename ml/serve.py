"""
Real-time HuggingFace mDeBERTa-v3-base SafeConnect moderation FastAPI service.
Loads the fine-tuned checkpoint from ml/artifacts/mdeberta-safeconnect and performs
calibrated CPU inference without heuristic shortcuts or mocked outputs.
"""
from __future__ import annotations

import os
import time
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Dict, List, Optional

import torch
import uvicorn
from fastapi import FastAPI, HTTPException
from pydantic import BaseModel, Field
from transformers import AutoModelForSequenceClassification, AutoTokenizer

BASE_DIR = Path(__file__).resolve().parent
DEFAULT_CHECKPOINT = BASE_DIR / "artifacts" / "mdeberta-safeconnect"
os.environ.setdefault("HF_HOME", str(BASE_DIR / "hf_cache"))
os.environ.setdefault("TOKENIZERS_PARALLELISM", "false")

LABELS: List[str] = [
    "SAFE",
    "PROFANITY",
    "TARGETED_ABUSE",
    "HARASSMENT",
    "VIOLENT_THREAT",
    "EDUCATIONAL_OR_REPORTING_CONTEXT",
    "UNCERTAIN",
]

CONFIDENCE_MIN_DECISIVE = float(os.environ.get("MODERATION_CONFIDENCE_THRESHOLD", "0.42"))
VIOLENT_CONF_THRESHOLD = float(os.environ.get("MODERATION_VIOLENT_THRESHOLD", "0.36"))
MARGIN_MIN_DECISIVE = float(os.environ.get("MODERATION_MARGIN_THRESHOLD", "0.08"))

state: Dict[str, object] = {
    "tokenizer": None,
    "model": None,
    "loaded": False,
    "checkpoint_dir": str(DEFAULT_CHECKPOINT),
    "load_error": None,
}


class ModerateRequest(BaseModel):
    text: str = Field(..., min_length=1, max_length=2500)
    context_messages: Optional[List[str]] = Field(default=None, max_length=5)


class ModerateResponse(BaseModel):
    label: str
    raw_predicted_label: str
    confidence: float
    second_label: str
    second_confidence: float
    uncertain: bool
    scores: Dict[str, float]
    model_id: str
    latency_ms: float


def load_model() -> None:
    checkpoint = Path(os.environ.get("MDEBERTA_CHECKPOINT_DIR", str(DEFAULT_CHECKPOINT)))
    state["checkpoint_dir"] = str(checkpoint)
    if not checkpoint.exists() or not (checkpoint / "config.json").exists():
        state["loaded"] = False
        state["load_error"] = f"Fine-tuned checkpoint not found at {checkpoint}"
        return

    try:
        try:
            tokenizer = AutoTokenizer.from_pretrained(checkpoint)
        except Exception:
            tokenizer = AutoTokenizer.from_pretrained(checkpoint, use_fast=False)

        model = AutoModelForSequenceClassification.from_pretrained(checkpoint)
        model = model.float()
        model.eval()
        torch.set_num_threads(max(1, min(6, os.cpu_count() or 4)))
        state["tokenizer"] = tokenizer
        state["model"] = model
        state["loaded"] = True
        state["load_error"] = None
    except Exception as exc:
        state["loaded"] = False
        state["load_error"] = str(exc)


@asynccontextmanager
async def lifespan(_app: FastAPI):
    load_model()
    yield
    state["model"] = None
    state["tokenizer"] = None
    state["loaded"] = False


app = FastAPI(title="SkillForge SafeConnect mDeBERTa Moderation Service", lifespan=lifespan)


@app.get("/health")
def health() -> dict:
    return {
        "status": "ok" if state["loaded"] else "unavailable",
        "modelLoaded": bool(state["loaded"]),
        "modelId": "microsoft/mdeberta-v3-base (fine-tuned)",
        "checkpointDir": state["checkpoint_dir"],
        "error": state["load_error"],
        "labels": LABELS,
    }


@app.post("/moderate", response_model=ModerateResponse)
@torch.inference_mode()
def moderate(req: ModerateRequest) -> ModerateResponse:
    if not state["loaded"] or state["model"] is None or state["tokenizer"] is None:
        raise HTTPException(
            status_code=503,
            detail=state["load_error"] or "mDeBERTa moderation model is not loaded",
        )

    started = time.perf_counter()
    tokenizer = state["tokenizer"]
    model = state["model"]

    inputs = tokenizer(
        req.text.strip(),
        truncation=True,
        max_length=128,
        return_tensors="pt",
    )
    outputs = model(**inputs)
    probs = torch.softmax(outputs.logits[0], dim=-1).cpu().tolist()

    id2label = model.config.id2label
    scores: Dict[str, float] = {}
    ranked: List[tuple[str, float]] = []
    for idx, p in enumerate(probs):
        lbl = str(id2label.get(idx) or id2label.get(str(idx)) or LABELS[idx])
        val = round(float(p), 4)
        scores[lbl] = val
        ranked.append((lbl, val))

    ranked.sort(key=lambda item: item[1], reverse=True)
    top_label, top_conf = ranked[0]
    sec_label, sec_conf = ranked[1] if len(ranked) > 1 else ("SAFE", 0.0)

    # Uncertainty calibration:
    # Agreement between SAFE and EDUCATIONAL_OR_REPORTING_CONTEXT represents combined benign confidence,
    # whereas close competition involving harmful classes triggers UNCERTAIN for human context review.
    benign_set = {"SAFE", "EDUCATIONAL_OR_REPORTING_CONTEXT"}
    benign_mass = scores.get("SAFE", 0.0) + scores.get("EDUCATIONAL_OR_REPORTING_CONTEXT", 0.0)
    benign_agreement = top_label in benign_set and (
        sec_label in benign_set or benign_mass >= 0.52
    )

    if benign_agreement:
        uncertain = False
        final_label = top_label
    elif top_label == "VIOLENT_THREAT" and top_conf >= VIOLENT_CONF_THRESHOLD and sec_label not in benign_set:
        uncertain = False
        final_label = "VIOLENT_THREAT"
    else:
        uncertain = (
            top_label == "UNCERTAIN"
            or top_conf < CONFIDENCE_MIN_DECISIVE
            or (top_conf - sec_conf) < MARGIN_MIN_DECISIVE
        )
        final_label = (
            "UNCERTAIN"
            if (uncertain or (top_label == "VIOLENT_THREAT" and top_conf < CONFIDENCE_MIN_DECISIVE))
            else top_label
        )

    latency_ms = round((time.perf_counter() - started) * 1000.0, 2)
    return ModerateResponse(
        label=final_label,
        raw_predicted_label=top_label,
        confidence=top_conf,
        second_label=sec_label,
        second_confidence=sec_conf,
        uncertain=(final_label == "UNCERTAIN"),
        scores=scores,
        model_id="microsoft/mdeberta-v3-base (fine-tuned)",
        latency_ms=latency_ms,
    )


if __name__ == "__main__":
    port = int(os.environ.get("MODERATION_PORT", "8001"))
    uvicorn.run(app, host="127.0.0.1", port=port, log_level="warning")
