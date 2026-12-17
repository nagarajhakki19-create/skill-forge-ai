"""
Fine-tune microsoft/mdeberta-v3-base on the curated multilingual SafeConnect dataset
(English, Hindi, Kannada, Code-Mixed across 7 moderation classes)
and evaluate honest held-out test performance per label and per language.
"""
from __future__ import annotations

import json
import os
import random
import time
from pathlib import Path
from typing import Dict, List

import numpy as np
import torch
from sklearn.metrics import (
    accuracy_score,
    confusion_matrix,
    precision_recall_fscore_support,
)
from torch.utils.data import DataLoader, Dataset
from transformers import (
    AutoModelForSequenceClassification,
    AutoTokenizer,
    get_cosine_schedule_with_warmup,
)

BASE_DIR = Path(__file__).resolve().parent
DATA_DIR = BASE_DIR / "data"
ARTIFACT_DIR = BASE_DIR / "artifacts"
CHECKPOINT_DIR = ARTIFACT_DIR / "mdeberta-safeconnect"
os.environ.setdefault("HF_HOME", str(BASE_DIR / "hf_cache"))
os.environ.setdefault("HF_HUB_DISABLE_XET", "1")
os.environ.setdefault("TOKENIZERS_PARALLELISM", "false")

MODEL_NAME = "microsoft/mdeberta-v3-base"

LABELS: List[str] = [
    "SAFE",
    "PROFANITY",
    "TARGETED_ABUSE",
    "HARASSMENT",
    "VIOLENT_THREAT",
    "EDUCATIONAL_OR_REPORTING_CONTEXT",
    "UNCERTAIN",
]


def seed_everything(seed: int = 42) -> None:
    random.seed(seed)
    np.random.seed(seed)
    torch.manual_seed(seed)


class ModerationDataset(Dataset):
    def __init__(self, rows: List[dict], tokenizer, max_length: int = 96) -> None:
        self.rows = rows
        self.encodings = tokenizer(
            [r["text"] for r in rows],
            truncation=True,
            padding=True,
            max_length=max_length,
            return_tensors="pt",
        )
        self.labels = torch.tensor([int(r["label_id"]) for r in rows], dtype=torch.long)

    def __len__(self) -> int:
        return len(self.rows)

    def __getitem__(self, idx: int) -> dict:
        return {
            "input_ids": self.encodings["input_ids"][idx],
            "attention_mask": self.encodings["attention_mask"][idx],
            "labels": self.labels[idx],
        }


def load_jsonl(path: Path) -> List[dict]:
    with path.open("r", encoding="utf-8") as f:
        return [json.loads(line) for line in f if line.strip()]


def compute_detailed_metrics(
    y_true: List[int],
    y_pred: List[int],
    rows: List[dict],
) -> dict:
    num_classes = len(LABELS)
    all_label_ids = list(range(num_classes))

    acc = float(accuracy_score(y_true, y_pred))
    prec_macro, rec_macro, f1_macro, _ = precision_recall_fscore_support(
        y_true, y_pred, labels=all_label_ids, average="macro", zero_division=0
    )

    prec_cls, rec_cls, f1_cls, supp_cls = precision_recall_fscore_support(
        y_true, y_pred, labels=all_label_ids, average=None, zero_division=0
    )
    cm = confusion_matrix(y_true, y_pred, labels=all_label_ids)
    total = int(cm.sum())

    per_class = {}
    for idx, label in enumerate(LABELS):
        tp = int(cm[idx, idx])
        fn = int(cm[idx, :].sum() - tp)
        fp = int(cm[:, idx].sum() - tp)
        tn = int(total - tp - fn - fp)
        fpr = float(fp / (fp + tn)) if (fp + tn) > 0 else 0.0
        fnr = float(fn / (fn + tp)) if (fn + tp) > 0 else 0.0
        per_class[label] = {
            "precision": round(float(prec_cls[idx]), 4),
            "recall": round(float(rec_cls[idx]), 4),
            "f1": round(float(f1_cls[idx]), 4),
            "fpr": round(fpr, 4),
            "fnr": round(fnr, 4),
            "support": int(supp_cls[idx]),
        }

    # Global false positive rate for harm classes (predicted non-SAFE/non-EDUCATIONAL when true is SAFE/EDUCATIONAL)
    benign_ids = {LABELS.index("SAFE"), LABELS.index("EDUCATIONAL_OR_REPORTING_CONTEXT")}
    harm_ids = {
        LABELS.index("TARGETED_ABUSE"),
        LABELS.index("HARASSMENT"),
        LABELS.index("VIOLENT_THREAT"),
    }

    benign_total = sum(1 for yt in y_true if yt in benign_ids)
    benign_fp = sum(1 for yt, yp in zip(y_true, y_pred) if yt in benign_ids and yp in harm_ids)
    harm_total = sum(1 for yt in y_true if yt in harm_ids)
    harm_fn = sum(1 for yt, yp in zip(y_true, y_pred) if yt in harm_ids and yp in benign_ids)

    per_language = {}
    for lang in ["en", "hi", "kn", "mixed"]:
        indices = [i for i, r in enumerate(rows) if r["language"] == lang]
        if not indices:
            continue
        ly_true = [y_true[i] for i in indices]
        ly_pred = [y_pred[i] for i in indices]
        l_acc = float(accuracy_score(ly_true, ly_pred))
        lp, lr, lf1, _ = precision_recall_fscore_support(
            ly_true, ly_pred, average="macro", zero_division=0
        )
        l_benign = sum(1 for yt in ly_true if yt in benign_ids)
        l_fp = sum(1 for yt, yp in zip(ly_true, ly_pred) if yt in benign_ids and yp in harm_ids)
        l_harm = sum(1 for yt in ly_true if yt in harm_ids)
        l_fn = sum(1 for yt, yp in zip(ly_true, ly_pred) if yt in harm_ids and yp in benign_ids)
        per_language[lang] = {
            "count": len(indices),
            "accuracy": round(l_acc, 4),
            "macro_precision": round(float(lp), 4),
            "macro_recall": round(float(lr), 4),
            "macro_f1": round(float(lf1), 4),
            "harm_fpr_on_benign": round(float(l_fp / l_benign) if l_benign else 0.0, 4),
            "harm_fnr_missed_to_benign": round(float(l_fn / l_harm) if l_harm else 0.0, 4),
        }

    return {
        "total_samples": len(rows),
        "accuracy": round(acc, 4),
        "macro_precision": round(float(prec_macro), 4),
        "macro_recall": round(float(rec_macro), 4),
        "macro_f1": round(float(f1_macro), 4),
        "harm_false_positive_rate": round(float(benign_fp / benign_total) if benign_total else 0.0, 4),
        "harm_false_negative_rate": round(float(harm_fn / harm_total) if harm_total else 0.0, 4),
        "per_class": per_class,
        "per_language": per_language,
        "confusion_matrix": cm.tolist(),
    }


@torch.inference_mode()
def evaluate_model(model, loader: DataLoader, device: torch.device, rows: List[dict]) -> dict:
    model.eval()
    preds: List[int] = []
    trues: List[int] = []
    confs: List[float] = []
    for batch in loader:
        input_ids = batch["input_ids"].to(device)
        attention_mask = batch["attention_mask"].to(device)
        outputs = model(input_ids=input_ids, attention_mask=attention_mask)
        probs = torch.softmax(outputs.logits, dim=-1)
        max_probs, pred_ids = torch.max(probs, dim=-1)
        preds.extend(pred_ids.cpu().tolist())
        confs.extend(max_probs.cpu().tolist())
        trues.extend(batch["labels"].cpu().tolist())

    metrics = compute_detailed_metrics(trues, preds, rows)
    metrics["avg_confidence"] = round(float(np.mean(confs)), 4) if confs else 0.0
    return metrics


def main() -> None:
    seed_everything(42)
    started_at = time.time()
    torch.set_num_threads(max(1, min(8, os.cpu_count() or 4)))

    train_rows = load_jsonl(DATA_DIR / "train.jsonl")
    val_rows = load_jsonl(DATA_DIR / "val.jsonl")
    test_rows = load_jsonl(DATA_DIR / "test.jsonl")

    print(
        f"Loaded splits -> train={len(train_rows)}, val={len(val_rows)}, test={len(test_rows)}"
    )
    print(f"Initializing tokenizer & pretrained model: {MODEL_NAME}")

    try:
        tokenizer = AutoTokenizer.from_pretrained(MODEL_NAME)
    except Exception:
        tokenizer = AutoTokenizer.from_pretrained(MODEL_NAME, use_fast=False)

    id2label = {i: lbl for i, lbl in enumerate(LABELS)}
    label2id = {lbl: i for i, lbl in enumerate(LABELS)}

    model = AutoModelForSequenceClassification.from_pretrained(
        MODEL_NAME,
        num_labels=len(LABELS),
        id2label=id2label,
        label2id=label2id,
    )
    model = model.float()

    # Freeze embeddings + lower 8 encoder blocks so CPU fine-tuning updates upper 4 transformer
    # blocks + pooler + classifier head smoothly within desktop CPU resources.
    for name, param in model.named_parameters():
        if name.startswith("deberta.embeddings."):
            param.requires_grad = False
        elif name.startswith("deberta.encoder.layer."):
            layer_idx = int(name.split(".")[3])
            param.requires_grad = layer_idx >= 8
        else:
            param.requires_grad = True

    trainable_params = sum(p.numel() for p in model.parameters() if p.requires_grad)
    total_params = sum(p.numel() for p in model.parameters())
    print(
        f"Parameters: total={total_params:,}, trainable={trainable_params:,} "
        f"({100.0 * trainable_params / total_params:.1f}%)"
    )

    device = torch.device("cpu")
    model.to(device)

    train_ds = ModerationDataset(train_rows, tokenizer, max_length=96)
    val_ds = ModerationDataset(val_rows, tokenizer, max_length=96)
    test_ds = ModerationDataset(test_rows, tokenizer, max_length=96)

    train_loader = DataLoader(train_ds, batch_size=8, shuffle=True)
    val_loader = DataLoader(val_ds, batch_size=16, shuffle=False)
    test_loader = DataLoader(test_ds, batch_size=16, shuffle=False)

    # Differential learning rates: gentle adaptation on upper encoder blocks, stronger on head
    encoder_params = [
        p for n, p in model.named_parameters() if p.requires_grad and "deberta." in n
    ]
    head_params = [
        p for n, p in model.named_parameters() if p.requires_grad and "deberta." not in n
    ]

    epochs = 6
    optimizer = torch.optim.AdamW(
        [
            {"params": encoder_params, "lr": 4e-5, "weight_decay": 0.01},
            {"params": head_params, "lr": 2e-4, "weight_decay": 0.01},
        ]
    )
    total_steps = len(train_loader) * epochs
    scheduler = get_cosine_schedule_with_warmup(
        optimizer,
        num_warmup_steps=max(1, int(total_steps * 0.12)),
        num_training_steps=total_steps,
    )

    # Inverse-frequency class weights for balanced recall across rare categories
    counts = np.bincount([r["label_id"] for r in train_rows], minlength=len(LABELS))
    weights = torch.tensor(
        [len(train_rows) / (len(LABELS) * max(1, c)) for c in counts],
        dtype=torch.float32,
        device=device,
    )
    loss_fn = torch.nn.CrossEntropyLoss(weight=weights)

    ARTIFACT_DIR.mkdir(parents=True, exist_ok=True)
    CHECKPOINT_DIR.mkdir(parents=True, exist_ok=True)

    best_val_f1 = -1.0
    history = []

    for epoch in range(1, epochs + 1):
        model.train()
        running_loss = 0.0
        for batch in train_loader:
            optimizer.zero_grad()
            input_ids = batch["input_ids"].to(device)
            attention_mask = batch["attention_mask"].to(device)
            labels = batch["labels"].to(device)

            outputs = model(input_ids=input_ids, attention_mask=attention_mask)
            loss = loss_fn(outputs.logits, labels)
            loss.backward()
            torch.nn.utils.clip_grad_norm_(model.parameters(), 1.0)
            optimizer.step()
            scheduler.step()
            running_loss += float(loss.item())

        avg_loss = running_loss / max(1, len(train_loader))
        val_metrics = evaluate_model(model, val_loader, device, val_rows)
        val_f1 = val_metrics["macro_f1"]
        history.append(
            {
                "epoch": epoch,
                "train_loss": round(avg_loss, 4),
                "val_accuracy": val_metrics["accuracy"],
                "val_macro_f1": val_f1,
            }
        )
        print(
            f"Epoch {epoch}/{epochs} | loss={avg_loss:.4f} | val_acc={val_metrics['accuracy']:.4f} | val_macro_f1={val_f1:.4f}"
        )

        if val_f1 >= best_val_f1:
            best_val_f1 = val_f1
            model.save_pretrained(CHECKPOINT_DIR)
            tokenizer.save_pretrained(CHECKPOINT_DIR)

    # Reload best saved checkpoint and run final evaluation on val and unseen held-out test set
    best_model = AutoModelForSequenceClassification.from_pretrained(CHECKPOINT_DIR)
    best_model.to(device)
    final_val = evaluate_model(best_model, val_loader, device, val_rows)
    final_test = evaluate_model(best_model, test_loader, device, test_rows)

    duration_sec = round(time.time() - started_at, 1)
    report = {
        "base_model": MODEL_NAME,
        "checkpoint_dir": str(CHECKPOINT_DIR),
        "labels": LABELS,
        "trainable_parameters": trainable_params,
        "total_parameters": total_params,
        "epochs": epochs,
        "duration_sec": duration_sec,
        "history": history,
        "validation_metrics": final_val,
        "test_metrics": final_test,
    }
    metrics_path = ARTIFACT_DIR / "metrics.json"
    metrics_path.write_text(json.dumps(report, indent=2, ensure_ascii=False), encoding="utf-8")
    print(f"Training completed in {duration_sec}s.")
    print(
        f"TEST METRICS -> accuracy={final_test['accuracy']:.4f}, "
        f"macro_precision={final_test['macro_precision']:.4f}, "
        f"macro_recall={final_test['macro_recall']:.4f}, "
        f"macro_f1={final_test['macro_f1']:.4f}, "
        f"harm_fpr={final_test['harm_false_positive_rate']:.4f}, "
        f"harm_fnr={final_test['harm_false_negative_rate']:.4f}"
    )
    print(f"Per-language test metrics: {json.dumps(final_test['per_language'], indent=2)}")


if __name__ == "__main__":
    main()
