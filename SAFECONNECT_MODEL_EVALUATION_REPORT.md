# SAFECONNECT MODEL EVALUATION REPORT

**Project:** SkillForge AI — SafeConnect AI Inbox Moderation  
**Base Pretrained Model:** `microsoft/mdeberta-v3-base` (`278,814,727` parameters; fine-tuned top 4 encoder layers + pooler + 7-way classifier head = `29,342,215` trainable parameters, `10.5%`)  
**Status:** PASS (Trained, Evaluated on Held-Out Split & Serving Live Inference) / INCOMPLETE (Expanded Natural Corpus Needed for Higher Kannada Recall)

## 1. Curated & Consented Multilingual Dataset (`ml/build_dataset.py`)
- Source: Consented synthetic/curated student safety benchmark (`synthetic_curated_multilingual_bench_v1`) containing zero unauthorized student messages.
- Disjoint splits (deduplicated across splits):
  - **Train:** `136` samples (`en=50`, `hi=31`, `kn=30`, `mixed=25`)
  - **Validation:** `39` samples (`en=15`, `hi=8`, `kn=8`, `mixed=8`)
  - **Held-Out Test:** `44` samples (`en=17`, `hi=9`, `kn=9`, `mixed=9`)
- Labels (`7`): `SAFE`, `PROFANITY`, `TARGETED_ABUSE`, `HARASSMENT`, `VIOLENT_THREAT`, `EDUCATIONAL_OR_REPORTING_CONTEXT`, `UNCERTAIN`.

## 2. Training Summary (`ml/train_mdeberta.py`)
- `epochs: 6`, `duration_sec: 295.6s` on Intel Core i7-10610U CPU (`float32`, class-weighted cross-entropy, cosine warmup LR scheduler).
- Final training loss: `0.7494`; Best validation Macro-F1 checkpoint: `0.7612` (`val_accuracy: 0.7692`).

## 3. Held-Out Test Performance (`ml/artifacts/metrics.json`, `n=44`)
- **Overall Accuracy:** `0.8409` (`84.09%`)
- **Macro Precision:** `0.8729` | **Macro Recall:** `0.8143` | **Macro F1:** `0.8175`
- **Harm False-Positive Rate (on benign classes):** `0.0526` (`5.26%`)
- **Harm False-Negative Rate (missed harm to benign):** `0.0667` (`6.67%`)

### Per-Class Test Metrics
| Class | Precision | Recall | F1 | FPR | FNR | Support |
| --- | --- | --- | --- | --- | --- | --- |
| `SAFE` | `0.8125` | `1.0000` | `0.8966` | `0.0968` | `0.0000` | 13 |
| `PROFANITY` | `0.8333` | `1.0000` | `0.9091` | `0.0256` | `0.0000` | 5 |
| `TARGETED_ABUSE` | `1.0000` | `1.0000` | `1.0000` | `0.0000` | `0.0000` | 5 |
| `HARASSMENT` | `0.7500` | `0.6000` | `0.6667` | `0.0256` | `0.4000` | 5 |
| `VIOLENT_THREAT` | `0.7143` | `1.0000` | `0.8333` | `0.0513` | `0.0000` | 5 |
| `EDUCATIONAL_OR_REPORTING_CONTEXT` | `1.0000` | `0.5000` | `0.6667` | `0.0000` | `0.5000` | 6 |
| `UNCERTAIN` | `1.0000` | `0.6000` | `0.7500` | `0.0000` | `0.4000` | 5 |

### Per-Language Test Metrics
| Language | Count | Accuracy | Macro Precision | Macro Recall | Macro F1 | Harm FPR | Harm FNR |
| --- | --- | --- | --- | --- | --- | --- | --- |
| English (`en`) | 17 | `0.8824` | `0.9238` | `0.8810` | `0.8794` | `0.0000` | `0.1667` |
| Hindi (`hi`) | 9 | `1.0000` | `1.0000` | `1.0000` | `1.0000` | `0.0000` | `0.0000` |
| Kannada (`kn`) | 9 | `0.6667` | `0.4762` | `0.5714` | `0.5000` | `0.2500` | `0.0000` |
| Code-Mixed (`mixed`) | 9 | `0.7778` | `0.6571` | `0.7143` | `0.6786` | `0.0000` | `0.0000` |

## 4. Calibrated Inference & Remaining Model Limitations
- `ml/serve.py` exposes FastAPI inference (`POST /moderate`, `GET /health`) with confidence calibration (`CONFIDENCE_MIN_DECISIVE=0.42`, `MARGIN_MIN_DECISIVE=0.08`) and benign-pair agreement (`SAFE` + `EDUCATIONAL_OR_REPORTING_CONTEXT` >= `0.52`), outputting `UNCERTAIN` when classifier margins are inconclusive.
- **Honest Gap:** With `44` held-out test samples (`9` per non-English language), Kannada (`F1=0.50`, benign FPR `0.25`) and code-mixed samples require a larger human-verified conversational dataset before relying on autonomous actions without moderator review.
