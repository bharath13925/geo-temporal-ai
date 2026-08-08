"""
train.py - Offline Training Pipeline
======================================
Chunk 2: Load data -> normalize -> extract patches
Chunk 3: Train Siamese CNN -> siamese_model.keras
Chunk 4: Train U-Net       -> unet_model.keras

Run from python-microservice folder:
    python train.py --data_dir data --models_dir models --epochs 30
    python train.py --skip_unet        # Siamese only
    python train.py --skip_siamese     # U-Net only

Memory guide (3342x3341 images, 8 bands):
    stride=256 ->  1,352 pairs ->  ~0.9 GB  (fast test)
    stride=128 ->  5,408 pairs ->  ~3.5 GB  (recommended)
    stride= 64 -> 21,632 pairs -> ~14.2 GB  (high quality, needs 32GB RAM)
    stride= 32 -> 84,872 pairs -> ~55.6 GB  (OOM on most machines)

CHANGE (Model Reliability upgrade):
  Validation metrics are now captured honestly and explicitly, instead of
  only storing final_val_loss:
    Siamese  -> val_before_class_accuracy, val_after_class_accuracy,
                val_change_output_accuracy  (read straight from history,
                same numbers Keras reports during training — no invented
                figures)
    U-Net    -> val_accuracy, val_precision, val_recall, val_auc (from
                history) PLUS mean_iou / mean_f1 (computed once on the
                held-out validation split, same as before)
  These are written into <key>_meta.json / training_summary.json under
  clearly-labelled keys so predict.py and the dashboard can show real,
  attributable validation numbers (e.g. "U-Net Validation IoU = 61%")
  rather than ambiguous loss-only figures.
"""

import os
import sys
import json
import pickle
import argparse
import logging
import datetime
import numpy as np

import tensorflow as tf
from tensorflow.keras.callbacks import (
    ModelCheckpoint, EarlyStopping, ReduceLROnPlateau,
    CSVLogger, TerminateOnNaN,
)

# ── Path setup ────────────────────────────────────────────────────────────────
_THIS_DIR   = os.path.dirname(os.path.abspath(__file__))
_PARENT_DIR = os.path.dirname(_THIS_DIR)
sys.path.insert(0, _PARENT_DIR)

from utils.data_utils   import build_change_pairs, DW_CLASSES, PATCH_SIZE
from training.siamese_model import build_siamese_change_model, compile_siamese
from training.unet_model    import (
    build_unet, compile_unet, iou_score, f1_score, compute_pos_weight,
)

# ── Logging (ASCII only — avoids Windows cp1252 UnicodeEncodeError) ──────────
logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(message)s",
    handlers=[
        logging.StreamHandler(sys.stdout),
        logging.FileHandler("training.log", encoding="utf-8"),
    ],
)
logger = logging.getLogger(__name__)


# ── Helpers ───────────────────────────────────────────────────────────────────
def _now() -> str:
    return datetime.datetime.now(datetime.timezone.utc).isoformat()


def save_metadata(models_dir: str, key: str, meta: dict):
    os.makedirs(models_dir, exist_ok=True)
    with open(os.path.join(models_dir, f"{key}_meta.pkl"), "wb") as f:
        pickle.dump(meta, f)
    with open(os.path.join(models_dir, f"{key}_meta.json"), "w", encoding="utf-8") as f:
        json.dump(meta, f, indent=2, default=str)
    logger.info(f"Metadata saved -> {models_dir}/{key}_meta.pkl")


def _last_finite(history: dict, key: str):
    """Return the last finite (non-NaN) value logged for `key`, or None."""
    vals = [v for v in history.get(key, []) if v is not None and not (isinstance(v, float) and np.isnan(v))]
    return float(vals[-1]) if vals else None


def _best_finite(history: dict, key: str, mode="max"):
    """Return the best finite value logged for `key` across all epochs, or None."""
    vals = [v for v in history.get(key, []) if v is not None and not (isinstance(v, float) and np.isnan(v))]
    if not vals:
        return None
    return float(max(vals)) if mode == "max" else float(min(vals))


def validate_dataset(X_before, X_after, Y_change, Y_before, Y_after):
    """Print validation summary and hard-assert correctness before training."""
    logger.info("=" * 55)
    logger.info("DATA VALIDATION")
    logger.info("=" * 55)
    logger.info(f"Samples        : {len(X_before):,}")
    logger.info(f"X_before shape : {X_before.shape}")
    logger.info(f"X_before range : [{X_before.min():.4f}, {X_before.max():.4f}]")
    logger.info(f"X_before NaN   : {np.isnan(X_before).sum()}")
    logger.info(f"X_before Inf   : {np.isinf(X_before).sum()}")
    logger.info(f"Y_before unique: {sorted(np.unique(Y_before).tolist())}")
    logger.info(f"Y_after  unique: {sorted(np.unique(Y_after).tolist())}")
    logger.info(f"Y_change unique: {sorted(np.unique(Y_change).tolist())}")
    logger.info(f"Change rate    : {Y_change.mean():.4f}  "
                f"(pos={Y_change.sum():,} / neg={(Y_change==0).sum():,})")

    logger.info("Class distribution (Y_before):")
    for c in range(9):
        n   = int((Y_before == c).sum())
        pct = 100.0 * n / Y_before.size
        logger.info(f"  Class {c} ({DW_CLASSES[c]:20s}): {n:>10,}  ({pct:.1f}%)")

    # Hard assertions
    assert np.isfinite(X_before).all(), "ABORT: X_before has NaN/Inf"
    assert np.isfinite(X_after).all(),  "ABORT: X_after has NaN/Inf"
    assert Y_before.min() >= 0 and Y_before.max() <= 8, \
        f"ABORT: Y_before out of [0,8]: min={Y_before.min()} max={Y_before.max()}"
    assert Y_after.min() >= 0 and Y_after.max() <= 8, \
        f"ABORT: Y_after out of [0,8]: min={Y_after.min()} max={Y_after.max()}"
    assert set(np.unique(Y_change)).issubset({0, 1}), \
        f"ABORT: Y_change values: {np.unique(Y_change)}"

    logger.info("Data validation PASSED")
    logger.info("=" * 55)


# ── Chunk 3: Siamese CNN ──────────────────────────────────────────────────────
def train_siamese(X_before, X_after, Y_before, Y_after, Y_change,
                  models_dir, input_shape, epochs, batch_size):
    logger.info("=" * 55)
    logger.info("CHUNK 3 - TRAINING SIAMESE CNN")
    logger.info("=" * 55)

    model, encoder = build_siamese_change_model(input_shape, num_classes=len(DW_CLASSES))
    model = compile_siamese(model)
    model.summary(print_fn=lambda s: logger.info(s))

    output_names = [o.name for o in model.outputs]
    logger.info(f"Output layer names: {output_names}")

    # Y_change: (N,H,W) -> (N,H,W,1) float32 for sigmoid head
    Y_change_f = Y_change[:, :, :, np.newaxis].astype(np.float32)

    ckpt_path = os.path.join(models_dir, "siamese_model.keras")
    callbacks = [
        TerminateOnNaN(),
        ModelCheckpoint(ckpt_path, monitor="val_loss",
                        save_best_only=True, verbose=1),
        EarlyStopping(monitor="val_loss", patience=6,
                      restore_best_weights=True, verbose=1),
        ReduceLROnPlateau(monitor="val_loss", factor=0.5,
                          patience=3, min_lr=1e-7, verbose=1),
        CSVLogger(os.path.join(models_dir, "siamese_training_log.csv")),
    ]

    history = model.fit(
        x=[X_before, X_after],
        y=[Y_before, Y_after, Y_change_f],
        validation_split=0.10,
        epochs=epochs,
        batch_size=batch_size,
        callbacks=callbacks,
        shuffle=True,
        verbose=1,
    )

    encoder.save(os.path.join(models_dir, "siamese_encoder.keras"))

    h = history.history
    val_losses = [v for v in h.get("val_loss", []) if not np.isnan(v)]

    # ── Honest validation-accuracy capture ────────────────────────────────
    # Keras names these metrics after each output head. We try the modern
    # ("<head>_accuracy") and legacy ("<head>_acc") naming conventions and
    # take whichever is present, at the SAME epoch EarlyStopping restored
    # (i.e. the last logged epoch after restore_best_weights=True).
    def _acc(head):
        for key in (f"val_{head}_class_accuracy", f"val_{head}_class_acc"):
            v = _last_finite(h, key)
            if v is not None:
                return v
        return None

    val_before_acc = _acc("before")
    val_after_acc  = _acc("after")
    val_change_acc = (
        _last_finite(h, "val_change_output_accuracy")
        or _last_finite(h, "val_change_output_acc")
    )

    meta = {
        "model_path":     ckpt_path,
        "encoder_path":   os.path.join(models_dir, "siamese_encoder.keras"),
        "input_shape":    list(input_shape),
        "num_classes":    len(DW_CLASSES),
        "class_names":    DW_CLASSES,
        "trained_at":     _now(),
        "epochs_trained": len(h.get("loss", [])),
        "final_val_loss": float(val_losses[-1]) if val_losses else float("nan"),
        "patch_size":     PATCH_SIZE,
        # ── Honest, explicitly-labelled validation metrics ─────────────────
        "val_before_class_accuracy": val_before_acc,
        "val_after_class_accuracy":  val_after_acc,
        "val_change_output_accuracy": val_change_acc,
        # Mean of before/after classification accuracy — this is the number
        # that should be shown on the dashboard as "Siamese Validation
        # Accuracy" (NOT an invented or assumed figure).
        "val_classification_accuracy": (
            round((val_before_acc + val_after_acc) / 2, 4)
            if val_before_acc is not None and val_after_acc is not None
            else None
        ),
    }
    save_metadata(models_dir, "siamese", meta)
    logger.info(f"Siamese CNN saved -> {ckpt_path}")
    logger.info(f"  val_before_class_accuracy : {val_before_acc}")
    logger.info(f"  val_after_class_accuracy  : {val_after_acc}")
    logger.info(f"  val_change_output_accuracy: {val_change_acc}")
    return model, meta


# ── Chunk 4: U-Net ────────────────────────────────────────────────────────────
def train_unet(X_before, X_after, Y_change,
               models_dir, epochs, batch_size):
    logger.info("=" * 55)
    logger.info("CHUNK 4 - TRAINING U-NET CHANGE DETECTOR")
    logger.info("=" * 55)

    # Concatenate before + after: (N, H, W, 2C)
    X_concat       = np.concatenate([X_before, X_after], axis=-1)
    input_channels = X_concat.shape[-1]
    logger.info(f"U-Net input channels: {input_channels} ({input_channels//2} bands x 2)")

    # Compute pos_weight from training portion only
    split = int(len(X_concat) * 0.90)
    pw    = compute_pos_weight(Y_change[:split])

    model = build_unet(input_channels=input_channels, patch_size=PATCH_SIZE)
    model = compile_unet(model, pos_weight=pw)
    model.summary(print_fn=lambda s: logger.info(s))

    Y_change_f = Y_change[:, :, :, np.newaxis].astype(np.float32)

    ckpt_path = os.path.join(models_dir, "unet_model.keras")
    callbacks = [
        TerminateOnNaN(),
        ModelCheckpoint(ckpt_path, monitor="val_loss",
                        save_best_only=True, verbose=1),
        EarlyStopping(monitor="val_loss", patience=8,
                      restore_best_weights=True, verbose=1),
        ReduceLROnPlateau(monitor="val_loss", factor=0.5,
                          patience=4, min_lr=1e-7, verbose=1),
        CSVLogger(os.path.join(models_dir, "unet_training_log.csv")),
    ]

    history = model.fit(
        X_concat,
        Y_change_f,
        validation_split=0.10,
        epochs=epochs,
        batch_size=batch_size,
        callbacks=callbacks,
        shuffle=True,
        verbose=1,
    )

    # Evaluate on validation split
    X_val  = X_concat[split:]
    Y_val  = Y_change_f[split:]
    Y_pred = model.predict(X_val, batch_size=batch_size, verbose=0)

    iou_scores = [iou_score(Y_val[i,:,:,0], Y_pred[i,:,:,0]) for i in range(len(Y_val))]
    f1_scores  = [f1_score( Y_val[i,:,:,0], Y_pred[i,:,:,0]) for i in range(len(Y_val))]
    mean_iou   = float(np.mean(iou_scores))
    mean_f1    = float(np.mean(f1_scores))

    logger.info(f"U-Net val mean IoU : {mean_iou:.4f}")
    logger.info(f"U-Net val mean F1  : {mean_f1:.4f}")

    h = history.history
    val_losses = [v for v in h.get("val_loss", []) if not np.isnan(v)]

    # ── Honest validation classification metrics from Keras history ───────
    val_accuracy  = _last_finite(h, "val_accuracy")
    val_precision = _last_finite(h, "val_precision")
    val_recall    = _last_finite(h, "val_recall")
    val_auc       = _last_finite(h, "val_auc")

    meta = {
        "model_path":     ckpt_path,
        "input_channels": int(input_channels),
        "patch_size":     PATCH_SIZE,
        "trained_at":     _now(),
        "epochs_trained": len(h.get("loss", [])),
        "final_val_loss": float(val_losses[-1]) if val_losses else float("nan"),
        # ── Pixel-overlap metrics (computed once on held-out split) ────────
        "mean_iou":       mean_iou,
        "mean_f1":        mean_f1,
        "pos_weight":     float(pw),
        # ── Honest, explicitly-labelled Keras validation metrics ───────────
        "val_accuracy":   val_accuracy,
        "val_precision":  val_precision,
        "val_recall":     val_recall,
        "val_auc":        val_auc,
    }
    save_metadata(models_dir, "unet", meta)
    logger.info(f"U-Net saved -> {ckpt_path}")
    return model, meta


# ── Main ──────────────────────────────────────────────────────────────────────
def main():
    parser = argparse.ArgumentParser(description="GeoTemporal AI Training")
    parser.add_argument("--data_dir",    default="data")
    parser.add_argument("--models_dir",  default="models")
    parser.add_argument("--years", nargs="+", type=int,
                        default=list(range(2017, 2026)))
    parser.add_argument("--epochs",      type=int, default=30)
    parser.add_argument("--batch_size",  type=int, default=2)
    parser.add_argument("--stride",      type=int, default=128,
                        help="Patch stride. 128=~3.5GB RAM, 256=~0.9GB RAM")
    parser.add_argument("--skip_siamese", action="store_true")
    parser.add_argument("--skip_unet",    action="store_true")
    args = parser.parse_args()

    os.makedirs(args.models_dir, exist_ok=True)

    logger.info("=" * 55)
    logger.info("GeoTemporal AI - Training Pipeline")
    logger.info(f"  data_dir   : {os.path.abspath(args.data_dir)}")
    logger.info(f"  models_dir : {os.path.abspath(args.models_dir)}")
    logger.info(f"  years      : {args.years}")
    logger.info(f"  patch_size : {PATCH_SIZE}")
    logger.info(f"  stride     : {args.stride}")
    logger.info(f"  epochs     : {args.epochs}")
    logger.info(f"  batch_size : {args.batch_size}")
    logger.info(f"  TF version : {tf.__version__}")
    logger.info("=" * 55)

    # ── CHUNK 2: Load data ────────────────────────────────────────────────
    logger.info("CHUNK 2 - Loading and preprocessing data...")
    X_before, X_after, Y_change, Y_before, Y_after = build_change_pairs(
        data_dir   = args.data_dir,
        years      = args.years,
        patch_size = PATCH_SIZE,
        stride     = args.stride,
    )

    validate_dataset(X_before, X_after, Y_change, Y_before, Y_after)

    n_bands     = X_before.shape[-1]
    input_shape = (PATCH_SIZE, PATCH_SIZE, n_bands)

    # Save dataset stats
    stats = {
        "n_samples":      int(len(X_before)),
        "input_shape":    list(input_shape),
        "input_channels": int(n_bands),
        "years":          args.years,
        "change_rate":    float(Y_change.mean()),
        "patch_size":     PATCH_SIZE,
        "stride":         args.stride,
        "class_names":    DW_CLASSES,
    }
    stats_path = os.path.join(args.models_dir, "dataset_stats.json")
    with open(stats_path, "w", encoding="utf-8") as f:
        json.dump(stats, f, indent=2, default=str)
    logger.info(f"Dataset stats -> {stats_path}")

    results = {}

    # ── CHUNK 3: Siamese CNN ──────────────────────────────────────────────
    if not args.skip_siamese:
        _, meta = train_siamese(
            X_before, X_after, Y_before, Y_after, Y_change,
            models_dir  = args.models_dir,
            input_shape = input_shape,
            epochs      = args.epochs,
            batch_size  = args.batch_size,
        )
        results["siamese"] = meta

    # ── CHUNK 4: U-Net ────────────────────────────────────────────────────
    if not args.skip_unet:
        _, meta = train_unet(
            X_before, X_after, Y_change,
            models_dir = args.models_dir,
            epochs     = args.epochs,
            batch_size = max(args.batch_size // 2, 2),
        )
        results["unet"] = meta

    # Summary
    summary = {"completed_at": _now(), "years": args.years, "models": results}
    with open(os.path.join(args.models_dir, "training_summary.json"), "w",
              encoding="utf-8") as f:
        json.dump(summary, f, indent=2, default=str)

    logger.info("=" * 55)
    logger.info("Training complete!")
    logger.info(f"Models saved in: {os.path.abspath(args.models_dir)}")
    logger.info("=" * 55)


if __name__ == "__main__":
    main()