"""
inference/predict.py  —  Full Inference Pipeline  (Chunks 8 – 17)
==================================================================
Chunk 8   Load Sentinel TIFs + labels for year pair (10-channel stack)
Chunk 9   Siamese CNN  → class maps before/after
Chunk 10  U-Net        → binary change probability map
Chunk 11  Semantic transition detection  (code = from*10 + to)
Chunk 12  3×3 spatial refinement  (majority filter, removes noise)
Chunk 13  Fuzzy confidence  (0.7 × model_prob + 0.3 × neighbour_agreement)
Chunk 14  Explainable-AI  (NDVI/NDBI + human-readable natural-language bullets)
Chunk 15  Lat / Lon  from GeoTIFF metadata  (rasterio + pyproj)
Chunk 16  Area calculation  (10 m × 10 m pixels → hectares)
Chunk 17  Visualization maps  (base-64 PNG strings sent to frontend)
           — confidence map now uses Red/Yellow/Green colour coding

CHANGES vs v1 / v2 / v3 — see previous revisions (spectral verification,
honest model-reliability metrics, 10-channel input alignment via the
shared utils.data_utils.load_year_data() pipeline).

CHANGES vs v4  (INFERENCE-SPEED OPTIMIZATION — zero workflow/output change):
  This revision touches ONLY how fast the pipeline runs. Every chunk,
  every field in the JSON response, every model architecture, every
  preprocessing formula is byte-for-byte identical to v3. Nothing was
  redesigned, retrained, or removed. Details of each change are in the
  accompanying explanation, but in summary:

 16. FIXED A REAL 2x REDUNDANCY IN SIAMESE INFERENCE.
       predict_year_pair() used to call the patch-extraction +
       model.predict() loop TWICE — once "for before", once "for after" —
       even though a single Siamese forward pass already returns both
       heads (`preds[0]` = before, `preds[1]` = after) plus the change
       head. The second call re-ran the identical model on the identical
       patches and threw away 2/3 of what it computed. This is now a
       single pass (`_siamese_classify_both`) that produces the exact
       same `cls_before` / `cls_after` arrays from one forward pass.
       This alone is roughly half of the Siamese CNN's ~11 minutes.

 17. COMPILED (tf.function) INFERENCE INSTEAD OF REPEATED .predict().
       `model.predict()` rebuilds a tf.data pipeline and runs callback /
       distribute-strategy bookkeeping on every call. When called once
       per small batch across hundreds of patches, that per-call
       overhead adds up. Both models are now wrapped once in
       `tf.function(reduce_retracing=True)` at load time and invoked
       directly (`model(x, training=False)`), which traces to a graph
       once and reuses it for every batch.

 18. WARM-UP PASS AT MODEL LOAD, NOT AT FIRST REQUEST.
       The one-time tf.function trace cost now happens during
       `_init_models()` (service startup) using dummy zero patches,
       instead of being silently absorbed into whichever user's request
       happens to be first.

 19. LARGER, CONFIGURABLE BATCH SIZES.
       Siamese batch 16 → 64, U-Net batch 8 → 32 by default (env-var
       overridable: SIAMESE_BATCH_SIZE, UNET_BATCH_SIZE). Fewer, larger
       batches mean fewer Python/TF call-overhead round-trips and better
       GPU/vectorized-CPU utilization, with no change to per-patch math.

 20. PARALLEL + CACHED YEAR LOADING (Chunk 8).
       year_start and year_end are now loaded concurrently on a small
       thread pool (rasterio I/O and NumPy both release the GIL for the
       bulk of this work), and each year's decoded 10-channel stack is
       cached in memory on the predictor instance so re-querying a year
       that was already loaded (e.g. 2021 as "after" in one request,
       then "before" in the next) is instant instead of re-reading and
       re-normalizing the TIFs.

 21. GPU MEMORY GROWTH ENABLED AT IMPORT.
       Prevents TensorFlow from pre-allocating the entire GPU up front,
       which can slow down process start and cause needless contention
       if the Flask microservice shares a GPU with anything else.

 22. OPTIONAL MIXED PRECISION (OFF BY DEFAULT).
       `ENABLE_MIXED_PRECISION=1` switches compute to mixed_float16 on
       GPU for a further speedup on Tensor-Core hardware. Left OFF by
       default because it can shift the least-significant digits of
       raw probabilities — opt in explicitly if exact bit-for-bit parity
       with the fp32 model is not a hard requirement for you.

 23. FASTER PNG ENCODING FOR MAP GENERATION (Chunk 17), configurable via
       PNG_OPTIMIZE (default: on, i.e. unchanged from v3).

 24. DETERMINISTIC, DATA-DRIVEN TRANSITION COLORING (frontend fix).
       Replaced the old hard-coded TRANSITION_COLORS lookup table (which
       only had entries for a handful of transitions and silently fell
       back to flat gray "Other" for everything else — the exact bug
       reported: map/legend/table disagreeing, and legend entries like
       "→ Water" missing a source class) with a deterministic
       golden-angle hue function keyed on the transition code
       (from_class*10+to_class). ANY transition that actually occurs now
       gets its own distinct, reproducible color — the SAME color every
       time the same transition appears, on this map or any other. The
       resulting `label -> hex` mapping is now also returned in the API
       response as `transition_colors`, so the frontend legend and the
       transition table read the exact same colors used to paint the
       PNG, instead of re-deriving (and risking disagreeing with) them.
       Nothing about transition DETECTION changed — only how already-
       detected transitions are colored for display.

  Nothing in Chunks 11–17's actual math changed. Same transition codes,
  same 3×3 majority filter, same 0.7/0.3 confidence blend, same NDVI/NDBI
  verification thresholds, same lat/lon + area formulas, same JSON keys
  (plus the new, additive `transition_colors` field).
"""

from __future__ import annotations

import os
import sys
import io
import json
import base64
import colorsys
import logging
import threading
import concurrent.futures
import numpy as np

import tensorflow as tf
from PIL import Image
import rasterio
from rasterio.transform import xy as rio_xy
from scipy.ndimage import generic_filter, label as cc_label, center_of_mass

_THIS_DIR   = os.path.dirname(os.path.abspath(__file__))
_MICRO_DIR  = os.path.dirname(_THIS_DIR)
sys.path.insert(0, _MICRO_DIR)

from utils.data_utils import (
    sanitize_labels, load_year_data,
    DW_CLASSES, PATCH_SIZE, NUM_CLASSES,
    NDVI_CHANNEL_IDX, NDBI_CHANNEL_IDX,
)

# ── GridFS model storage + object-storage TIFF abstraction ──────────────────
# Requirements 1/5/13: routes model + data-file resolution through
# config.MODEL_STORAGE_MODE / DATA_STORAGE_MODE instead of always
# assuming a fixed local path. Defaults reproduce the exact previous
# local-dev behaviour (MODEL_STORAGE_MODE=local, DATA_STORAGE_MODE=local)
# — nothing below changes any existing local run.
import config
from inference import model_loader
from storage import object_store

logger = logging.getLogger(__name__)

# ── Performance configuration (all env-overridable; defaults chosen to be
#    safe/conservative — they speed things up without changing outputs) ──────
_SIAMESE_BATCH          = int(os.environ.get("SIAMESE_BATCH_SIZE", "64"))
_UNET_BATCH             = int(os.environ.get("UNET_BATCH_SIZE", "32"))
_ENABLE_MIXED_PRECISION = os.environ.get("ENABLE_MIXED_PRECISION", "0") == "1"
_PNG_OPTIMIZE           = os.environ.get("PNG_OPTIMIZE", "1") == "1"
_MAX_LOAD_WORKERS       = int(os.environ.get("MAX_LOAD_WORKERS", "2"))
_YEAR_CACHE_SIZE        = int(os.environ.get("YEAR_CACHE_SIZE", "4"))


def _configure_tf_runtime() -> None:
    """
    Runs once at import time.

    1. GPU memory growth: without this, TF grabs ~all GPU memory on first
       op, which slows process startup and can starve other processes
       sharing the GPU. Growth mode allocates on demand — same math,
       faster/steadier startup.
    2. Optional mixed precision: OFF by default (see Change 22 above).
    """
    try:
        gpus = tf.config.list_physical_devices("GPU")
        for gpu in gpus:
            try:
                tf.config.experimental.set_memory_growth(gpu, True)
            except Exception as exc:
                logger.warning("Could not set memory growth on %s: %s", gpu, exc)

        if _ENABLE_MIXED_PRECISION and gpus:
            from tensorflow.keras import mixed_precision
            mixed_precision.set_global_policy("mixed_float16")
            logger.info("Mixed precision (mixed_float16) ENABLED for GPU inference.")
        elif _ENABLE_MIXED_PRECISION and not gpus:
            logger.warning("ENABLE_MIXED_PRECISION=1 but no GPU found — ignoring.")
    except Exception as exc:
        logger.warning("TF runtime configuration skipped: %s", exc)


_configure_tf_runtime()

# ── Class colour palette (Dynamic World) ─────────────────────────────────────
CLASS_COLORS: dict[int, list[int]] = {
    0: [  0,  97, 255],   # Water
    1: [  0, 168,   0],   # Trees
    2: [122, 182,   0],   # Grass
    3: [ 78, 122,   0],   # Flooded Vegetation
    4: [255, 216,   0],   # Crops
    5: [148, 103,  36],   # Shrub & Scrub
    6: [255,  80,  80],   # Built Area
    7: [200, 180, 140],   # Bare Ground
    8: [255, 255, 255],   # Snow & Ice
}

# ── Change 24: deterministic, data-driven transition colouring ──────────────
# WHY THIS REPLACED THE OLD TRANSITION_COLORS LOOKUP TABLE:
# The previous implementation was a hand-curated dict with entries for
# only ~11 of the 72 possible from→to class pairs; anything not in the
# table silently rendered flat gray ("Other"), which is exactly the bug
# reported — the legend shown to the user (hard-coded in the React
# components) and the colors actually painted onto the transitionMap PNG
# could disagree, and genuine transitions like "Crops → Water" or
# "Shrub & Scrub → Trees" had no distinct color at all.
#
# _color_for_transition_code() instead derives a color purely from the
# transition code itself (from_class*10 + to_class) using golden-angle
# hue stepping (137.508° — the same trick used for well-separated
# categorical palettes), so:
#   - EVERY possible transition gets its own distinct, reproducible color
#     — no lookup table to fall out of sync with what actually occurs.
#   - The SAME transition always gets the SAME color, on this analysis or
#     any other, in the legend, the map, and the table.
# The resulting per-transition color map is exposed to the frontend as
# `transition_colors` in the API response, so nothing needs to be
# re-derived (and risk disagreeing) client-side.
def _color_for_transition_code(code: int) -> list[int]:
    hue = (code * 137.508) % 360.0
    r, g, b = colorsys.hls_to_rgb(hue / 360.0, 0.5, 0.65)
    return [int(round(r * 255)), int(round(g * 255)), int(round(b * 255))]


def _rgb_to_hex(rgb: list[int]) -> str:
    return "#{:02x}{:02x}{:02x}".format(*[max(0, min(255, int(c))) for c in rgb])


def _transition_color_map(transition_stats: list[dict]) -> dict[str, str]:
    """
    Builds { "From Class → To Class": "#rrggbb" } from the transitions
    that ACTUALLY occurred in this result (transition_stats — already
    computed by _transition_stats()). Never hard-coded, never missing a
    from/to pair, always keyed on the exact label string the frontend
    already displays (TransitionTable.jsx / ChangeHotspotsCard.jsx /
    TransitionFilter.jsx all read `label`/`transition` fields that match
    this format exactly).
    """
    colors: dict[str, str] = {}
    for t in transition_stats:
        code = t["from_class"] * 10 + t["to_class"]
        colors[t["label"]] = _rgb_to_hex(_color_for_transition_code(code))
    return colors


# ── Dominant-change-type rules (to_class → label) ────────────────────────────
_CHANGE_TYPE_RULES = [
    # (to_class, min_fraction, label)
    (6, 0.10, "Urban Expansion"),
    (4, 0.10, "Agricultural Expansion"),
    (1, 0.10, "Vegetation Growth / Reforestation"),
    (0, 0.10, "Water Body Expansion"),
    (7, 0.10, "Bare Ground Increase"),
    (2, 0.10, "Grassland Conversion"),
    (3, 0.10, "Flooded Vegetation Change"),
]

# ── Change 26 — Policy-sensitive transitions (Hotspots feature) ──────────────
# WHAT THIS IS: a purely RULE-BASED categorization of transitions the model
# already produces — it is NOT a new classifier, does not touch confidence,
# and does not run any additional inference. A transition is flagged here
# if-and-only-if its (from_class_name, to_class_name) pair is in this set;
# nothing about confidence, area, or location affects the flag (Section 19
# — this must stay deterministic and independent of confidence).
#
# TERMINOLOGY: deliberately "policy-sensitive", never "illegal" — the ML
# pipeline has no way to know the legal/zoning/permit status of any given
# parcel. See POLICY_SENSITIVE_TOOLTIP-equivalent copy on the frontend
# (utils/hotspotFilters.js) for the exact user-facing disclaimer text.
#
# Centralized here (single source of truth) rather than scattered as
# string literals across historyController.js / the frontend / exports.
# Uses the project's real class names — verbatim entries from DW_CLASSES.
POLICY_SENSITIVE_TRANSITIONS: set[tuple[str, str]] = {
    ("Trees", "Built Area"),
    ("Crops", "Built Area"),
    ("Water", "Built Area"),
    ("Flooded Vegetation", "Built Area"),
}


def _is_policy_sensitive(from_name: str, to_name: str) -> bool:
    """Deterministic, confidence-independent membership test — see
    POLICY_SENSITIVE_TRANSITIONS above. Section 19: never derive this from
    confidence or any other per-pixel/per-hotspot statistic."""
    return (from_name, to_name) in POLICY_SENSITIVE_TRANSITIONS


# Section 5/18 safety valve — NOT a business "top 10" cap (Section 1
# explicitly forbids truncating hotspot records to 10 in the stored
# result). This only guards against a pathological scene producing an
# unreasonably large number of tiny connected components blowing past
# Express's JSON body-size limit (app.js: 15mb) when the result is saved
# to history. Defaults high enough that normal scenes never hit it.
_MAX_HOTSPOT_RECORDS = int(os.environ.get("MAX_HOTSPOT_RECORDS", "2000"))

# ── Change 11: NDVI/NDBI verification thresholds ─────────────────────────────
# A pixel's |NDVI delta| or |NDBI delta| at or above this is considered
# "strong" spectral evidence of real change. Below it, evidence is scaled
# down linearly toward 0 — used to discount confidence where the model
# flags change but the spectral signal barely moved.
_NDVI_STRONG_DELTA = 0.15
_NDBI_STRONG_DELTA = 0.10


# ── helpers ───────────────────────────────────────────────────────────────────

def _load_model(models_dir: str, stem: str):
    for ext in (".keras", ".h5"):
        path = os.path.join(models_dir, stem + ext)
        if os.path.exists(path):
            try:
                m = tf.keras.models.load_model(path, compile=False)
                logger.info("Loaded model: %s", path)
                return m, path
            except Exception as exc:
                logger.warning("Failed to load %s: %s", path, exc)
    return None, None


def _np_to_b64(arr: np.ndarray) -> str:
    """numpy (H,W,3) uint8  →  'data:image/png;base64,…' string"""
    if arr.ndim == 2:
        pil = Image.fromarray(arr.astype(np.uint8), mode="L").convert("RGB")
    else:
        pil = Image.fromarray(arr.astype(np.uint8), mode="RGB")
    buf = io.BytesIO()
    # PNG_OPTIMIZE=1 (default) preserves v3 behaviour exactly (smaller
    # files, slower encode). Set PNG_OPTIMIZE=0 to trade a slightly
    # larger base64 payload for faster map generation (Chunk 17).
    pil.save(buf, format="PNG", optimize=_PNG_OPTIMIZE)
    return "data:image/png;base64," + base64.b64encode(buf.getvalue()).decode()


def _resize(arr: np.ndarray, h: int, w: int, mode=Image.NEAREST) -> np.ndarray:
    if arr.ndim == 2:
        pil = Image.fromarray(arr.astype(np.uint8))
    else:
        pil = Image.fromarray(arr.astype(np.uint8))
    return np.array(pil.resize((w, h), mode))


# ── Change 2: Risk level ──────────────────────────────────────────────────────

def _risk_level(confidence_pct: float) -> str:
    if confidence_pct >= 80:
        return "HIGH"
    elif confidence_pct >= 60:
        return "MEDIUM"
    return "LOW"


# ── Change 3: Dominant change type ───────────────────────────────────────────

def _dominant_change_type(transition_stats: list[dict], total_changed: int) -> str:
    if not transition_stats or total_changed == 0:
        return "No Significant Change"
    # Find the to_class with the most pixels
    to_class_totals: dict[int, int] = {}
    for t in transition_stats:
        tc = t["to_class"]
        to_class_totals[tc] = to_class_totals.get(tc, 0) + t["pixel_count"]

    best_tc = max(to_class_totals, key=lambda k: to_class_totals[k])
    frac    = to_class_totals[best_tc] / total_changed

    for tc, min_frac, label in _CHANGE_TYPE_RULES:
        if tc == best_tc and frac >= min_frac:
            return label

    # Fallback: use top transition name
    return f"{transition_stats[0]['from_name']} → {transition_stats[0]['to_name']}"


# ── Change 4: Change severity ─────────────────────────────────────────────────

def _change_severity(pct_change: float) -> str:
    if pct_change < 5:
        return "Minor"
    elif pct_change < 20:
        return "Moderate"
    elif pct_change < 40:
        return "High"
    return "Very High"


# ── Change 6: Urban expansion area ───────────────────────────────────────────

def _urban_expansion(transition_stats: list[dict]) -> dict:
    """Sum all transitions → Built Area (class 6)."""
    urban_px = sum(t["pixel_count"] for t in transition_stats if t["to_class"] == 6)
    area_m2  = urban_px * 100       # 10 m × 10 m pixel
    area_ha  = area_m2 / 10_000.0
    return {
        "pixel_count": urban_px,
        "area_m2":     area_m2,
        "area_ha":     round(area_ha, 4),
    }


# ── Change 5: Temporal class-change summary ───────────────────────────────────

def _temporal_summary(
    dist_before: dict,
    dist_after:  dict,
    year_start:  int,
    year_end:    int,
) -> list[str]:
    """
    Compare class percentages between two years.
    Returns human-readable strings, e.g.:
      "Trees decreased by 4.6% (28.6% → 24.0%)"
    Only classes that changed by ≥ 0.5 % are reported.
    """
    lines = []
    for name in DW_CLASSES.values():
        b = dist_before.get(name, {}).get("percentage", 0.0)
        a = dist_after.get(name, {}).get("percentage", 0.0)
        delta = a - b
        if abs(delta) < 0.5:
            continue
        direction = "increased" if delta > 0 else "decreased"
        lines.append(
            f"{name} {direction} by {abs(delta):.1f}% "
            f"({b:.1f}% → {a:.1f}%) over the "
            f"{year_end - year_start}-year period."
        )
    return lines


# ── Change 8 / 12: Model reliability from training summary ───────────────────

def _model_reliability(models_dir: str) -> dict:
    """
    Read training_summary.json to surface HONEST validation metrics.

    Only ever reports numbers that were actually logged by train.py during
    training (val_classification_accuracy for Siamese; val_accuracy /
    val_precision / val_recall / mean_iou / mean_f1 for U-Net). Any metric
    not present in the training run (e.g. older model trained before this
    upgrade) is reported as None rather than guessed — the dashboard must
    treat None as "not available" and say so, never substitute a made-up
    figure.
    """
    # Requirement 1.10 — resolved the same local-vs-GridFS way as the
    # models themselves, instead of always assuming a local models_dir
    # path. Falls back to the old direct path if model_loader can't find
    # it (e.g. an older local-only setup), so this never regresses.
    path = model_loader.get_metadata_file("training_summary.json") or os.path.join(models_dir, "training_summary.json")
    defaults = {
        # Siamese
        "siamese_val_loss":               None,
        "siamese_epochs":                 25,
        "siamese_val_accuracy":           None,   # mean of before/after heads
        "siamese_val_before_accuracy":    None,
        "siamese_val_after_accuracy":     None,
        "siamese_val_change_accuracy":    None,
        # U-Net
        "unet_val_loss":                  None,
        "unet_mean_iou":                  None,
        "unet_mean_f1":                   None,
        "unet_val_accuracy":              None,
        "unet_val_precision":             None,
        "unet_val_recall":                None,
        "unet_val_auc":                   None,
        "unet_pos_weight":                None,
        # Provenance — lets the frontend show "Validated on held-out split"
        # vs "Metrics unavailable for this model version"
        "metrics_available": False,
    }
    try:
        with open(path, encoding="utf-8") as f:
            ts = json.load(f)
        s = ts.get("models", {}).get("siamese", {})
        u = ts.get("models", {}).get("unet", {})

        def _pct(v):
            return round(v * 100, 1) if isinstance(v, (int, float)) else None

        result = {
            "siamese_val_loss":  round(s.get("final_val_loss", 0), 4) if s.get("final_val_loss") else None,
            "siamese_epochs":    s.get("epochs_trained", 25),
            "siamese_val_accuracy":        _pct(s.get("val_classification_accuracy")),
            "siamese_val_before_accuracy": _pct(s.get("val_before_class_accuracy")),
            "siamese_val_after_accuracy":  _pct(s.get("val_after_class_accuracy")),
            "siamese_val_change_accuracy": _pct(s.get("val_change_output_accuracy")),

            "unet_val_loss":    round(u.get("final_val_loss", 0), 4) if u.get("final_val_loss") else None,
            "unet_mean_iou":    _pct(u.get("mean_iou")),
            "unet_mean_f1":     _pct(u.get("mean_f1")),
            "unet_val_accuracy":  _pct(u.get("val_accuracy")),
            "unet_val_precision": _pct(u.get("val_precision")),
            "unet_val_recall":    _pct(u.get("val_recall")),
            "unet_val_auc":       _pct(u.get("val_auc")),
            "unet_pos_weight":  round(u.get("pos_weight", 0), 2) if u.get("pos_weight") else None,
        }
        result["metrics_available"] = any(
            v is not None for k, v in result.items()
            if k not in ("siamese_epochs", "siamese_val_loss", "unet_val_loss", "unet_pos_weight")
        )
        return result
    except Exception as exc:
        logger.warning("Could not load training_summary.json: %s", exc)
        return defaults


# ── Change 9: Coloured confidence map ────────────────────────────────────────

def _confidence_color_map(conf: np.ndarray) -> np.ndarray:
    """
    Converts float confidence [0,1] → RGB:
      0.00 – 0.40  →  Red    (Low confidence)
      0.40 – 0.70  →  Yellow (Medium confidence)
      0.70 – 1.00  →  Green  (High confidence)
    """
    H, W  = conf.shape
    rgb   = np.zeros((H, W, 3), np.uint8)
    low   = conf < 0.40
    mid   = (conf >= 0.40) & (conf < 0.70)
    high  = conf >= 0.70

    rgb[low]  = [200,  50,  50]   # Red
    rgb[mid]  = [220, 180,   0]   # Yellow
    rgb[high] = [ 50, 180,  80]   # Green

    # Background (confidence == 0) stays black
    zero = conf == 0.0
    rgb[zero] = [20, 20, 30]
    return rgb


# ── Main predictor ────────────────────────────────────────────────────────────

class GeoTemporalPredictor:
    """
    Loads Siamese CNN + U-Net once, then serves predict_year_pair() calls.
    """

    MAP_SIZE = (512, 512)   # output visualisation size (pixels) — independent
                             # of model PATCH_SIZE, this is just the PNG export size

    def __init__(self, models_dir: str, data_dir: str):
        self.models_dir    = models_dir
        self.data_dir      = data_dir
        self.siamese_model = None
        self.unet_model    = None

        # Change 20: in-memory cache of already-loaded/decoded year stacks,
        # so a year requested in a previous call (e.g. as "after") is
        # served instantly if requested again (e.g. as "before" in the
        # next comparison) instead of re-reading + re-normalizing TIFs.
        self._year_cache: dict[int, tuple] = {}
        self._year_cache_lock = threading.Lock()

        # Changes 17/18: compiled inference functions, built once the
        # models are loaded, and warmed up immediately below.
        self._siamese_infer_fn = None
        self._unet_infer_fn    = None

        self._init_models()

    def _init_models(self):
        # Requirement 1/13 — models now come from model_loader.load_models(),
        # which resolves local-vs-GridFS (config.MODEL_STORAGE_MODE) and
        # keeps the loaded models cached in memory for the whole process,
        # so this is only ever a real load once per process — every
        # GeoTemporalPredictor instance and every request after that reuses
        # the same in-memory models. Nothing about local dev changes: the
        # default MODEL_STORAGE_MODE=local reads straight from
        # self.models_dir (== config.LOCAL_MODELS_DIR), exactly as before.
        self.siamese_model, self.unet_model = model_loader.load_models()
        if self.siamese_model is None:
            logger.warning("Siamese model not found (mode=%s, dir=%s)", config.MODEL_STORAGE_MODE, self.models_dir)
        if self.unet_model is None:
            logger.warning("U-Net model not found (mode=%s, dir=%s)", config.MODEL_STORAGE_MODE, self.models_dir)

        self._build_infer_fns()
        self._warmup()

    def _build_infer_fns(self):
        """
        Change 17: wrap each model in tf.function once at load time.

        model.predict() rebuilds a tf.data pipeline and runs distribute /
        callback bookkeeping on every invocation — fine for one call, but
        this pipeline calls it dozens of times per image (once per patch
        batch). Calling the model directly inside a compiled tf.function
        traces the forward pass to a graph ONCE and reuses it on every
        subsequent batch, cutting per-batch Python/TF overhead.

        reduce_retracing=True lets the same compiled graph be reused even
        when the final batch of patches is smaller than the configured
        batch size, instead of triggering a fresh (slow) retrace.
        """
        if self.siamese_model is not None:
            @tf.function(reduce_retracing=True)
            def _siamese_infer(pb, pa):
                return self.siamese_model([pb, pa], training=False)
            self._siamese_infer_fn = _siamese_infer

        if self.unet_model is not None:
            @tf.function(reduce_retracing=True)
            def _unet_infer(x):
                return self.unet_model(x, training=False)
            self._unet_infer_fn = _unet_infer

    def _warmup(self):
        """
        Change 18: pay the one-time tf.function trace cost at service
        startup (using dummy zero patches whose output is discarded),
        instead of silently adding it to the first real prediction
        request. Purely a timing change — no effect on any prediction.
        """
        try:
            if self._siamese_infer_fn is not None:
                dummy = tf.zeros((1, PATCH_SIZE, PATCH_SIZE, 10), dtype=tf.float32)
                self._siamese_infer_fn(dummy, dummy)
            if self._unet_infer_fn is not None:
                dummy2 = tf.zeros((1, PATCH_SIZE, PATCH_SIZE, 20), dtype=tf.float32)
                self._unet_infer_fn(dummy2)
            logger.info("Model warm-up complete (inference graphs traced).")
        except Exception as exc:
            logger.warning("Warm-up failed (non-fatal, first request will trace instead): %s", exc)

    def models_ready(self) -> bool:
        return self.siamese_model is not None and self.unet_model is not None

    # ── PUBLIC API ────────────────────────────────────────────────────────────

    def predict_year_pair(self, year_start: int, year_end: int, progress_callback=None) -> dict:
        """
        progress_callback, if provided, is called as progress_callback(stage_index)
        at the START of each of the 12 pipeline stages below (0-11), in the
        exact order this method actually executes them:

          0  Loading Sentinel Images
          1  Loading Dynamic World Labels
          2  Running Siamese CNN
          3  Running U-Net
          4  Transition Detection
          5  Spatial Refinement (3x3)
          6  Fuzzy Confidence
          7  NDVI/NDBI Verification
          8  Explainable AI
          9  Generating Maps
          10 Preparing Report
          11 Sending Results

        This is PURELY ADDITIVE (Prompt 1/2 progress tracking) — it does not
        change any inference math, output field, or execution order. Safe
        to call predict_year_pair(y0, y1) with no callback exactly as before.
        """
        def _emit(stage_index: int):
            if progress_callback:
                try:
                    progress_callback(stage_index)
                except Exception as exc:
                    logger.warning("progress_callback failed (non-fatal): %s", exc)

        if not self.models_ready():
            raise RuntimeError(
                "Models not loaded. Run train.py to generate .keras files."
            )

        logger.info("=== Inference  %d → %d ===", year_start, year_end)

        _emit(0)  # Loading Sentinel Images
        # ── Chunk 8: Load (10-channel: 8 Sentinel bands + NDVI + NDBI) ────────
        # Change 20: loaded in parallel (I/O-bound rasterio reads + NumPy
        # normalization both release the GIL for the bulk of their work)
        # and served from cache if this year was already decoded by a
        # previous request on this predictor instance.
        with concurrent.futures.ThreadPoolExecutor(max_workers=_MAX_LOAD_WORKERS) as ex:
            fut_b = ex.submit(self._load_year_cached, year_start)
            fut_a = ex.submit(self._load_year_cached, year_end)
            img_b, lbl_b, transform, crs = fut_b.result()
            img_a, lbl_a, _,         _   = fut_a.result()

        H = min(img_b.shape[0], img_a.shape[0])
        W = min(img_b.shape[1], img_a.shape[1])
        img_b = img_b[:H, :W];  img_a = img_a[:H, :W]
        lbl_b = lbl_b[:H, :W];  lbl_a = lbl_a[:H, :W]

        logger.info(
            "Loaded images: before=%s after=%s (expect (.,.,%d) — "
            "8 Sentinel bands + NDVI + NDBI)",
            img_b.shape, img_a.shape, 10,
        )
        _emit(1)  # Loading Dynamic World Labels (labels loaded alongside imagery above)

        # ── Change 1: Spectral indices — read directly from channels 8/9 ──────
        # NDVI/NDBI are computed exactly once, in utils/data_utils.py, during
        # _load_year() below (via load_year_data -> append_spectral_indices).
        # There is no second/duplicate computation here anymore — this avoids
        # any risk of inference using a different NDVI/NDBI formula than
        # training did.
        ndvi_b_map = img_b[:, :, NDVI_CHANNEL_IDX]
        ndvi_a_map = img_a[:, :, NDVI_CHANNEL_IDX]
        ndbi_b_map = img_b[:, :, NDBI_CHANNEL_IDX]
        ndbi_a_map = img_a[:, :, NDBI_CHANNEL_IDX]

        ndvi_change = float(np.nanmean(ndvi_a_map) - np.nanmean(ndvi_b_map))
        ndbi_change = float(np.nanmean(ndbi_a_map) - np.nanmean(ndbi_b_map))

        # Per-pixel spectral deltas — needed for the verification layer
        ndvi_delta_map = ndvi_a_map - ndvi_b_map
        ndbi_delta_map = ndbi_a_map - ndbi_b_map

        # ── Chunk 9: Siamese CNN ──────────────────────────────────────────────
        # Change 16: SINGLE forward pass now produces BOTH class maps.
        # (previously this called a "before" pass and then a separate,
        # fully redundant "after" pass over the exact same patches)
        _emit(2)  # Running Siamese CNN
        logger.info("Siamese CNN …")
        cls_before, cls_after = self._siamese_classify_both(img_b, img_a)

        # ── Chunk 10: U-Net ───────────────────────────────────────────────────
        _emit(3)  # Running U-Net
        logger.info("U-Net …")
        change_prob = self._unet_change(img_b, img_a)
        raw_mask    = (change_prob > 0.5).astype(np.uint8)

        # ── Chunk 11: Transitions ─────────────────────────────────────────────
        _emit(4)  # Transition Detection
        transition_map   = self._transition_map(cls_before, cls_after, raw_mask)
        transition_stats = self._transition_stats(cls_before, cls_after, raw_mask)

        # ── Change 24: deterministic transition colors — computed ONCE here,
        # from the actual transitions detected above, and reused for BOTH
        # the transitionMap PNG (_make_maps, below) and the API response
        # (`transition_colors`), so the map/legend/table can never disagree.
        transition_color_by_code: dict[int, list[int]] = {
            t["from_class"] * 10 + t["to_class"]: _color_for_transition_code(t["from_class"] * 10 + t["to_class"])
            for t in transition_stats
        }
        transition_colors_hex = _transition_color_map(transition_stats)

        # ── Chunk 12: Spatial refinement ──────────────────────────────────────
        _emit(5)  # Spatial Refinement (3x3)
        refined_mask = self._spatial_refine(raw_mask)

        # ── Chunk 13: Improved fuzzy confidence (Change 7) ────────────────────
        _emit(6)  # Fuzzy Confidence
        conf_map   = self._fuzzy_confidence(change_prob, refined_mask)

        # ── Change 11: NDVI/NDBI verification layer ───────────────────────────
        _emit(7)  # NDVI/NDBI Verification
        # Cross-checks the U-Net change mask against real spectral evidence.
        # Where the model says "changed" but NDVI/NDBI barely moved, the
        # per-pixel confidence is scaled down proportionally to how weak the
        # spectral support is, instead of being reported at face value.
        conf_map, verification = self._verify_with_spectral_indices(
            conf_map, refined_mask, ndvi_delta_map, ndbi_delta_map,
        )

        changed_px = int(refined_mask.sum())
        mean_conf  = (
            float(conf_map[refined_mask == 1].mean() * 100)
            if changed_px > 0 else 0.0
        )

        # ── Change 2: Risk level ──────────────────────────────────────────────
        risk_level = _risk_level(mean_conf)

        # ── Change 4: Change severity ─────────────────────────────────────────
        change_pct  = float(refined_mask.mean() * 100)
        severity    = _change_severity(change_pct)

        # ── Change 3: Dominant change type ────────────────────────────────────
        dominant_change_type = _dominant_change_type(transition_stats, changed_px)

        # ── Change 6: Urban expansion ─────────────────────────────────────────
        urban_expansion = _urban_expansion(transition_stats)

        # ── Chunk 14: Explanations (enhanced with Change 1, 10, 11) ────────────
        dist_before = self._class_dist(cls_before)
        dist_after  = self._class_dist(cls_after)

        _emit(8)  # Explainable AI
        explanations = self._explanations(
            cls_before, cls_after, change_prob, conf_map,
            refined_mask, transition_stats,
            ndvi_change, ndbi_change, urban_expansion,
            verification,
        )

        # ── Change 5: Temporal summary ────────────────────────────────────────
        temporal_summary = _temporal_summary(dist_before, dist_after, year_start, year_end)

        # ── Change 10: Conversion indicator ──────────────────────────────────
        conversion_indicator = self._conversion_indicator(
            transition_stats, changed_px, mean_conf
        )

        # ── Chunk 15: Lat / Lon ───────────────────────────────────────────────
        lat, lon = self._center_latlon(transform, H, W, crs)

        # ── Change 25 / Section 23: REAL raster bounds for GIS exports ────────
        # Computed once here from the actual source-raster transform+CRS
        # (see _raster_bounds_wgs84), NOT from center_lat/center_lon +
        # pixel-count. export_api.py's GeoTIFF export now uses this instead
        # of re-deriving an approximated box — the on-screen map viewer may
        # still use the lighter centroid approximation for visualization
        # only, per the spec ("frontend approximations may be used only for
        # visualization if necessary").
        raster_bounds = self._raster_bounds_wgs84(transform, crs, H, W)
        raster_crs_epsg = None
        try:
            raster_crs_epsg = crs.to_epsg() if crs else None
        except Exception:
            raster_crs_epsg = None

        # ── Change Hotspots: connected-component analysis ──────────────────────
        # Additive feature — identifies the top 10 distinct changed regions
        # (connected components of the refined change mask) ranked by area,
        # each with its own centroid lat/lon, confidence, and dominant
        # transition. Does not alter any existing field or computation.
        change_hotspots = self._detect_change_hotspots(
            refined_mask, transition_map, conf_map, transform, crs, H, W,
            changed_px,
        )

        # ── Chunk 16: Area ────────────────────────────────────────────────────
        area_m2 = changed_px * 100          # 10 m × 10 m pixel
        area_ha = area_m2 / 10_000.0

        # ── Change 8 / 12: Model reliability ───────────────────────────────────
        model_reliability = _model_reliability(self.models_dir)

        # top transition label
        top_label = (
            f"{transition_stats[0]['from_name']} → {transition_stats[0]['to_name']}"
            if transition_stats else "No change detected"
        )

        # ── Chunk 17: Maps ────────────────────────────────────────────────────
        _emit(9)  # Generating Maps
        logger.info("Generating maps …")
        maps = self._make_maps(
            year_start, year_end,
            cls_before, cls_after,
            refined_mask, transition_map, conf_map, H, W,
            transition_color_by_code,
        )

        _emit(10)  # Preparing Report (assembling the JSON payload below)
        return {
            # ── summary ──────────────────────────────────────────────────────
            "year_start":            year_start,
            "year_end":              year_end,
            "image_size":            {"height": H, "width": W},
            "change_detected":       changed_px > 0,
            "change_percentage":     round(change_pct, 3),
            "changed_pixels":        changed_px,
            # NOTE: explicitly named to avoid implying a statistically
            # calibrated probability — this is a spatial/fuzzy score.
            "mean_confidence":       round(mean_conf, 1),
            "confidence_label":      "Spatial Confidence Score",
            "top_transition":        top_label,
            "area_m2":               area_m2,
            "area_ha":               round(area_ha, 4),
            # ── Change 2: risk ───────────────────────────────────────────────
            "risk_level":            risk_level,
            # ── Change 3: dominant type ───────────────────────────────────────
            "dominant_change_type":  dominant_change_type,
            # ── Change 4: severity ────────────────────────────────────────────
            "change_severity":       severity,
            # ── Change 1: spectral indices ────────────────────────────────────
            "ndvi_change":           round(ndvi_change, 4),
            "ndbi_change":           round(ndbi_change, 4),
            # ── Change 5: temporal summary ────────────────────────────────────
            "temporal_summary":      temporal_summary,
            # ── Change 6: urban expansion ─────────────────────────────────────
            "urban_expansion":       urban_expansion,
            # ── Change 8/12: model reliability (honest, labelled metrics) ─────
            "model_reliability":     model_reliability,
            # ── Change 10: conversion indicator ──────────────────────────────
            "conversion_indicator":  conversion_indicator,
            # ── Change 11: NDVI/NDBI verification layer ──────────────────────
            "verification":          verification,
            # ── Change Hotspots: top changed regions (connected components) ──
            "change_hotspots":       change_hotspots,
            # ── location ─────────────────────────────────────────────────────
            "center_lat":            round(lat, 6) if lat is not None else None,
            "center_lon":            round(lon, 6) if lon is not None else None,
            # ── Change 25 / Section 23: real source-raster geospatial bounds
            # (EPSG:4326), for GIS exports (GeoTIFF) — NOT an approximation.
            # None only if the georeferencing read genuinely failed, in
            # which case export_api.py falls back to the old approximation.
            "raster_bounds":         raster_bounds,
            "raster_crs_epsg":       raster_crs_epsg,
            # ── XAI ──────────────────────────────────────────────────────────
            "explanations":          explanations,
            # ── transitions ──────────────────────────────────────────────────
            "transition_stats":      transition_stats[:10],
            # ── Change 24: single source of truth for transition color —
            # "From → To" label -> "#rrggbb", exactly matching what's
            # painted on maps.transitionMap. Frontend legend/table/filter
            # should read colors from here instead of hard-coding any.
            "transition_colors":     transition_colors_hex,
            # ── class distributions ──────────────────────────────────────────
            "class_distribution_before": dist_before,
            "class_distribution_after":  dist_after,
            # ── maps (base64 PNG) ─────────────────────────────────────────────
            "maps":                  maps,
            # ── meta ─────────────────────────────────────────────────────────
            "class_names":           DW_CLASSES,
            "class_colors":          CLASS_COLORS,
        }

    # ── Chunk 9 (Change 16: single-pass before+after) ──────────────────────────

    def _siamese_classify_both(self, img_b: np.ndarray, img_a: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
        """
        Runs the Siamese CNN ONCE over all patches and derives BOTH the
        before-class and after-class maps from that single pass.

        img_b, img_a: (H, W, 10) — 8 Sentinel bands + NDVI + NDBI, matching
        the exact input depth the Siamese model was trained on
        (input_shape [128, 128, 10]).

        WHY THIS WAS SLOW BEFORE:
        The model's forward pass already returns [before_class, after_class,
        change_output] together — that's how it was trained (see
        siamese_model.py: three named outputs from one shared encoder).
        The old code called a single-purpose helper twice (once per
        "which" value) and each call re-extracted the same patches and
        re-ran model.predict() on the same (patch_before, patch_after)
        pairs, discarding 2 of the 3 outputs each time. That is a full,
        unnecessary second forward pass through the entire encoder +
        both decoder heads for every patch in the image.

        WHY THIS FIX IS FASTER, WITH IDENTICAL OUTPUT:
        Extracting patches once and running the model once per patch
        batch produces numerically IDENTICAL before/after probability
        maps to the old two-call version (same weights, same inputs, same
        floating-point ops — nothing about the math changed), while doing
        roughly half the GPU/CPU work. Expected speedup: ~2x on the
        Siamese stage alone.
        """
        H, W, _ = img_b.shape
        prob_before = np.zeros((H, W, NUM_CLASSES), np.float32)
        prob_after  = np.zeros((H, W, NUM_CLASSES), np.float32)
        cnt         = np.zeros((H, W),              np.float32)
        half        = PATCH_SIZE // 2

        bb, ba, coords = [], [], []
        for y in range(0, H - PATCH_SIZE + 1, half):
            for x in range(0, W - PATCH_SIZE + 1, half):
                bb.append(img_b[y:y+PATCH_SIZE, x:x+PATCH_SIZE])
                ba.append(img_a[y:y+PATCH_SIZE, x:x+PATCH_SIZE])
                coords.append((y, x))

        infer = self._siamese_infer_fn or (
            lambda pb, pa: self.siamese_model([pb, pa], training=False)
        )

        for i in range(0, len(bb), _SIAMESE_BATCH):
            pb = tf.convert_to_tensor(np.array(bb[i:i + _SIAMESE_BATCH]), dtype=tf.float32)
            pa = tf.convert_to_tensor(np.array(ba[i:i + _SIAMESE_BATCH]), dtype=tf.float32)
            preds = infer(pb, pa)
            before_p = np.asarray(preds[0])
            after_p  = np.asarray(preds[1])
            for j, (y, x) in enumerate(coords[i:i + _SIAMESE_BATCH]):
                prob_before[y:y+PATCH_SIZE, x:x+PATCH_SIZE] += before_p[j]
                prob_after[ y:y+PATCH_SIZE, x:x+PATCH_SIZE] += after_p[j]
                cnt[y:y+PATCH_SIZE, x:x+PATCH_SIZE] += 1.0

        cnt = np.maximum(cnt, 1.0)
        for c in range(NUM_CLASSES):
            prob_before[:, :, c] /= cnt
            prob_after[:, :, c]  /= cnt

        cls_before = np.argmax(prob_before, axis=-1).astype(np.int32)
        cls_after  = np.argmax(prob_after,  axis=-1).astype(np.int32)
        return cls_before, cls_after

    # ── Chunk 10 ──────────────────────────────────────────────────────────────

    def _unet_change(self, img_b, img_a) -> np.ndarray:
        """
        img_b, img_a: (H, W, 10) each. Concatenated along the channel axis
        gives (H, W, 20) per patch, matching the U-Net's trained
        input_channels=20 (10-channel stack x 2 dates).

        Change 17/19: uses the compiled inference function (built once at
        model-load time) and a larger default batch size instead of
        repeated model.predict() calls — same per-patch math, less
        per-batch Python/TF overhead.
        """
        H, W  = img_b.shape[:2]
        prob  = np.zeros((H, W), np.float32)
        cnt   = np.zeros((H, W), np.float32)
        half  = PATCH_SIZE // 2

        patches, coords = [], []
        for y in range(0, H - PATCH_SIZE + 1, half):
            for x in range(0, W - PATCH_SIZE + 1, half):
                p = np.concatenate([
                    img_b[y:y+PATCH_SIZE, x:x+PATCH_SIZE],
                    img_a[y:y+PATCH_SIZE, x:x+PATCH_SIZE],
                ], axis=-1)
                patches.append(p)
                coords.append((y, x))

        infer = self._unet_infer_fn or (lambda x: self.unet_model(x, training=False))

        for i in range(0, len(patches), _UNET_BATCH):
            batch = tf.convert_to_tensor(np.array(patches[i:i + _UNET_BATCH]), dtype=tf.float32)
            preds = np.asarray(infer(batch))
            for j, (y, x) in enumerate(coords[i:i + _UNET_BATCH]):
                prob[y:y+PATCH_SIZE, x:x+PATCH_SIZE] += preds[j, :, :, 0]
                cnt[ y:y+PATCH_SIZE, x:x+PATCH_SIZE] += 1.0

        cnt = np.maximum(cnt, 1.0)
        return prob / cnt

    # ── Chunk 11 ──────────────────────────────────────────────────────────────

    def _transition_map(self, cls_b, cls_a, mask) -> np.ndarray:
        tm = np.zeros_like(cls_b, np.int32)
        ch = mask == 1
        tm[ch] = cls_b[ch] * 10 + cls_a[ch]
        return tm

    def _transition_stats(self, cls_b, cls_a, mask) -> list[dict]:
        ch = mask == 1
        if not ch.any():
            return []
        codes = cls_b[ch] * 10 + cls_a[ch]
        unique, counts = np.unique(codes, return_counts=True)
        out = []
        for code, cnt in zip(unique, counts):
            fc, tc = int(code) // 10, int(code) % 10
            if fc == tc:
                continue
            from_name = DW_CLASSES.get(fc, f"Class {fc}")
            to_name   = DW_CLASSES.get(tc, f"Class {tc}")
            out.append({
                "from_class":  fc,
                "to_class":    tc,
                "from_name":   from_name,
                "to_name":     to_name,
                "pixel_count": int(cnt),
                "label":       f"{from_name} → {to_name}",
                # Change 26 — same rule-based flag used on hotspot records,
                # exposed here too so any consumer of transition_stats
                # (e.g. TransitionTable.jsx) can rely on the same field.
                "is_policy_sensitive": _is_policy_sensitive(from_name, to_name),
            })
        out.sort(key=lambda x: x["pixel_count"], reverse=True)
        return out

    # ── Chunk 12 ──────────────────────────────────────────────────────────────

    def _spatial_refine(self, mask: np.ndarray) -> np.ndarray:
        """Majority filter: keep changed pixel only if ≥ 5/9 neighbours agree."""
        refined = generic_filter(
            mask.astype(np.float32),
            lambda v: 1.0 if v.sum() >= 5 else 0.0,
            size=3, mode="constant", cval=0.0,
        )
        return refined.astype(np.uint8)

    # ── Change Hotspots: connected-component analysis ─────────────────────────

    def _detect_change_hotspots(
        self,
        mask: np.ndarray,
        transition_map: np.ndarray,
        conf_map: np.ndarray,
        transform,
        crs,
        H: int,
        W: int,
        changed_px: int,
        min_pixels: int = 4,
    ) -> list[dict]:
        """
        Identifies ALL distinct changed regions via connected-component
        analysis (8-connectivity) on the refined change mask. Each component
        becomes one "hotspot" with its own centroid lat/lon, area, mean
        confidence, dominant from->to transition, its share of the total
        changed area, and a rule-based policy-sensitive flag.

        Components whose pixels show no genuine class-to-class transition
        (i.e. before_class == after_class for every pixel inside them, such
        as "Trees -> Trees") are excluded — these are not real land-use
        changes and should never be reported as a hotspot.

        This is purely additive: it reads the same refined_mask, transition_map,
        and conf_map already computed elsewhere in the pipeline and does not
        alter any existing prediction, training, or model logic.

        CHANGE 26 (Hotspots feature): this NO LONGER truncates to a fixed
        "top N" — the full, stored analysis result must retain every
        hotspot record so the frontend can offer "Top 10 Overall" /
        "Policy-Sensitive" / "All Transitions" / per-transition views as
        different CLIENT-SIDE slices of the SAME stored data, with zero
        re-inference. The list returned here is sorted by area (pixel
        count) descending; "Top 10" is purely a frontend display default
        applied on top of this full list. `_MAX_HOTSPOT_RECORDS` (module
        level) is a technical safety cap only — see its docstring — not a
        business rule. Components smaller than `min_pixels` are still
        dropped as noise (unchanged from before).
        """
        if mask.sum() == 0:
            return []

        # 8-connectivity structure (includes diagonal neighbours)
        structure = np.ones((3, 3), dtype=np.uint8)
        labeled, n_components = cc_label(mask, structure=structure)

        if n_components == 0:
            return []

        hotspots = []
        for comp_id in range(1, n_components + 1):
            comp_mask = labeled == comp_id
            pixel_count = int(comp_mask.sum())
            if pixel_count < min_pixels:
                continue

            area_ha = round(pixel_count * 100 / 10_000.0, 4)

            # Centroid (row, col) -> lat/lon via the same transform used
            # elsewhere in the pipeline (Chunk 15 logic, reused here)
            cy, cx = center_of_mass(comp_mask)
            lat, lon = self._pixel_to_latlon(transform, cy, cx, crs)

            # Mean confidence within this component
            comp_conf = float(conf_map[comp_mask].mean() * 100) if pixel_count > 0 else 0.0

            # Dominant transition within this component.
            #
            # transition_map only ever zeroes out Water->Water (code 0); it
            # does NOT zero out other same-class codes such as Trees->Trees
            # (11) or Crops->Crops (44). Those can leak in whenever a pixel
            # falls inside the spatially-refined change mask (which can
            # differ slightly from the raw U-Net mask transition_map was
            # built from) but the Siamese CNN classified before/after as the
            # same class. A "Trees -> Trees" hotspot is not a change at all,
            # so such codes are explicitly excluded before picking the
            # dominant transition — not just code 0.
            codes = transition_map[comp_mask]
            codes = codes[codes > 0]
            from_classes = codes // 10
            to_classes = codes % 10
            genuine = codes[from_classes != to_classes]  # drop same-class codes

            if genuine.size > 0:
                vals, counts = np.unique(genuine, return_counts=True)
                top_code = int(vals[np.argmax(counts)])
                fc, tc = top_code // 10, top_code % 10
                from_name = DW_CLASSES.get(fc, f"Class {fc}")
                to_name   = DW_CLASSES.get(tc, f"Class {tc}")
                transition_label = f"{from_name} → {to_name}"
            else:
                # No genuine class-to-class transition inside this component
                # (e.g. the region was flagged as "changed" by spatial
                # refinement alone, with no corroborating class change) —
                # skip it as a hotspot rather than mislabel it.
                continue

            hotspots.append({
                "lat":         round(lat, 6) if lat is not None else None,
                "lon":         round(lon, 6) if lon is not None else None,
                "area_ha":     area_ha,
                "pixel_count": pixel_count,
                "confidence":  round(comp_conf, 1),
                "transition":  transition_label,
                "from_class":  from_name,
                "to_class":    to_name,
                # Change 26 — added fields (Section 12 of the hotspots spec).
                # Existing field names (lat/lon/area_ha/confidence/transition/
                # from_class/to_class) are UNCHANGED — nothing renamed, so
                # every existing consumer (ChangeHotspotsCard.jsx,
                # InteractiveMapViewer.jsx markers, DownloadPanel.jsx GeoJSON
                # export, export_api.py shapefile export) keeps working as-is.
                "percentage": round(100.0 * pixel_count / changed_px, 2) if changed_px > 0 else 0.0,
                "is_policy_sensitive": _is_policy_sensitive(from_name, to_name),
            })

        hotspots.sort(key=lambda h: h["area_ha"], reverse=True)

        # Technical safety valve only (see _MAX_HOTSPOT_RECORDS docstring) —
        # NOT a "top 10" business rule. Logged loudly if it ever actually
        # triggers, since that would indicate an unusually noisy scene.
        if len(hotspots) > _MAX_HOTSPOT_RECORDS:
            logger.warning(
                "Hotspot count (%d) exceeds MAX_HOTSPOT_RECORDS (%d) — "
                "capping stored records as a size safety valve, NOT a "
                "business top-N rule. Consider raising MAX_HOTSPOT_RECORDS "
                "if this scene's full hotspot detail is needed.",
                len(hotspots), _MAX_HOTSPOT_RECORDS,
            )
            hotspots = hotspots[:_MAX_HOTSPOT_RECORDS]

        return hotspots

    def _raster_bounds_wgs84(self, transform, crs, H: int, W: int) -> dict | None:
        """
        Change 25 / Section 23 fix — REAL geospatial bounds for GIS exports,
        computed from the source raster's own affine transform + CRS,
        instead of the center-lat/lon + pixel-count APPROXIMATION used
        purely for on-screen map visualization (see geoBounds.js's honesty
        note, and export_api.py's old `_approximate_bounds`).

        Reprojects the raster's four true corner pixels — (0,0), (0,W),
        (H,0), (H,W) — through the actual transform and CRS to EPSG:4326,
        then returns their axis-aligned bounding box. This is what
        export_api.py now uses to georeference the exported GeoTIFF, so the
        exported file lines up with the source Sentinel-2 scene's real
        geometry rather than a simplified circle-around-the-centroid guess.

        Returns None (not raised) on any failure — callers already fall
        back to the old approximation, so a bounds failure here degrades
        gracefully instead of breaking the whole analysis.
        """
        try:
            from pyproj import Transformer
            corners_px = [(0, 0), (0, W), (H, 0), (H, W)]
            xs, ys = [], []
            for row, col in corners_px:
                x, y = rio_xy(transform, row, col)
                xs.append(x)
                ys.append(y)
            if crs and crs.to_epsg() != 4326:
                t = Transformer.from_crs(crs.to_epsg(), 4326, always_xy=True)
                lons, lats = [], []
                for x, y in zip(xs, ys):
                    lon, lat = t.transform(x, y)
                    lons.append(lon)
                    lats.append(lat)
            else:
                lons, lats = xs, ys
            return {
                "west":  round(min(lons), 6),
                "east":  round(max(lons), 6),
                "south": round(min(lats), 6),
                "north": round(max(lats), 6),
            }
        except Exception as exc:
            logger.warning("raster bounds computation failed: %s", exc)
            return None

    def _pixel_to_latlon(self, transform, row: float, col: float, crs):
        """Convert a (row, col) pixel coordinate to lat/lon using the same
        rasterio + pyproj approach as _center_latlon, but for an arbitrary
        pixel rather than only the scene centre."""
        try:
            from pyproj import Transformer
            x, y = rio_xy(transform, row, col)
            if crs and crs.to_epsg() != 4326:
                t = Transformer.from_crs(crs.to_epsg(), 4326, always_xy=True)
                lon, lat = t.transform(x, y)
            else:
                lon, lat = x, y
            return float(lat), float(lon)
        except Exception as exc:
            logger.warning("hotspot lat/lon failed: %s", exc)
            return None, None

    # ── Chunk 13 / Change 7: Improved fuzzy confidence ───────────────────────

    def _fuzzy_confidence(self, prob: np.ndarray, mask: np.ndarray) -> np.ndarray:
        """
        confidence = 0.7 × model_prob + 0.3 × neighbour_agreement
        Model prediction carries more weight (was 0.6 / 0.4 in v1).
        """
        neigh = generic_filter(
            mask.astype(np.float32),
            lambda v: v.sum() / 9.0,
            size=3, mode="constant", cval=0.0,
        )
        return np.clip(0.7 * prob + 0.3 * neigh, 0.0, 1.0)

    # ── Change 11: NDVI/NDBI change-verification layer ───────────────────────

    def _verify_with_spectral_indices(
        self,
        conf_map: np.ndarray,
        mask: np.ndarray,
        ndvi_delta_map: np.ndarray,
        ndbi_delta_map: np.ndarray,
    ) -> tuple[np.ndarray, dict]:
        """
        Cross-checks U-Net's change mask against real spectral evidence.

        For every pixel flagged as "changed", we look at how much NDVI and
        NDBI actually shifted between the two dates. If the shift is at or
        above the "strong evidence" threshold, the model's confidence is
        left untouched (spectral evidence backs up the prediction).

        If the shift is weaker than the threshold, confidence is scaled
        down PROPORTIONALLY to how weak the evidence is — e.g. a pixel
        with only half the expected NDVI/NDBI shift has its confidence
        multiplied by ~0.5, not by a fixed flat penalty. This avoids
        reporting an unverified, possibly-inflated confidence score for
        changes that the model "saw" but the spectral signal doesn't
        clearly support.

        Returns:
            adjusted_conf_map : same shape as conf_map, confidence scaled
                                  down on weakly-verified changed pixels
            verification      : dict summarising how much adjustment was
                                  applied, for transparency on the dashboard
        """
        ch = mask == 1
        n_changed = int(ch.sum())

        if n_changed == 0:
            return conf_map, {
                "method": "NDVI/NDBI spectral cross-check",
                "changed_pixels_checked": 0,
                "strongly_verified_pixels": 0,
                "weakly_verified_pixels": 0,
                "strongly_verified_pct": 0.0,
                "mean_evidence_strength_pct": 0.0,
                "mean_confidence_before_pct": 0.0,
                "mean_confidence_after_pct": 0.0,
                "confidence_adjustment_pct": 0.0,
                "summary": "No changed pixels were detected, so spectral verification was not required.",
            }

        # Evidence strength per pixel: how far the NDVI/NDBI shift is toward
        # the "strong evidence" threshold, clipped to [0, 1]. 1.0 = full
        # confidence retained; 0.0 = confidence collapses toward 0 because
        # neither index moved at all.
        ndvi_strength = np.clip(
            np.abs(ndvi_delta_map) / _NDVI_STRONG_DELTA, 0.0, 1.0
        )
        ndbi_strength = np.clip(
            np.abs(ndbi_delta_map) / _NDBI_STRONG_DELTA, 0.0, 1.0
        )
        # A change is spectrally supported if EITHER index shows a strong
        # shift (vegetation loss OR built-up gain are each sufficient
        # evidence on their own) — so we take the max, not the average.
        evidence_strength = np.maximum(ndvi_strength, ndbi_strength)

        mean_conf_before = float(conf_map[ch].mean() * 100)

        adjusted = conf_map.copy()
        # Floor of 0.4 so a pixel with zero spectral movement isn't pushed
        # all the way to 0 (the model may still be right — e.g. a transition
        # the chosen NDVI/NDBI bands don't capture well, like Crops<->Trees)
        # — but the confidence is still meaningfully discounted.
        scale = 0.4 + 0.6 * evidence_strength
        adjusted[ch] = conf_map[ch] * scale[ch]
        adjusted = np.clip(adjusted, 0.0, 1.0)

        mean_conf_after = float(adjusted[ch].mean() * 100)
        mean_evidence    = float(evidence_strength[ch].mean() * 100)
        strongly_verified = int((evidence_strength[ch] >= 0.9).sum())
        weakly_verified    = n_changed - strongly_verified

        verification = {
            "method": "NDVI/NDBI spectral cross-check",
            "changed_pixels_checked":   n_changed,
            "strongly_verified_pixels": strongly_verified,
            "weakly_verified_pixels":   weakly_verified,
            "strongly_verified_pct":    round(100.0 * strongly_verified / n_changed, 1),
            "mean_evidence_strength_pct": round(mean_evidence, 1),
            "mean_confidence_before_pct": round(mean_conf_before, 1),
            "mean_confidence_after_pct":  round(mean_conf_after, 1),
            "confidence_adjustment_pct":  round(mean_conf_before - mean_conf_after, 1),
            "summary": (
                f"{round(100.0 * strongly_verified / n_changed, 1)}% of flagged changes "
                f"are strongly supported by NDVI/NDBI spectral shifts. "
                f"Confidence was adjusted from {mean_conf_before:.1f}% to "
                f"{mean_conf_after:.1f}% after spectral cross-verification."
            ),
        }
        return adjusted, verification

    # ── Chunk 14 / Enhanced explanations (Changes 1, 10, 11) ──────────────────

    def _explanations(
        self, cls_b, cls_a, prob, conf, mask, ts,
        ndvi_change: float, ndbi_change: float,
        urban_expansion: dict,
        verification: dict,
    ) -> list[str]:
        if mask.sum() == 0:
            return ["No significant land-use change detected between the selected years."]

        ch         = mask == 1
        model_pct  = float(prob[ch].mean() * 100)
        conf_pct   = float(conf[ch].mean() * 100)
        change_pct = float(mask.mean() * 100)
        neigh_avg  = float(generic_filter(
            mask.astype(np.float32),
            lambda v: v.sum() / 9.0,
            size=3, mode="constant", cval=0.0,
        )[ch].mean() * 9)

        expl: list[str] = []

        # U-Net probability
        expl.append(
            f"U-Net change detection model flagged this region with "
            f"{model_pct:.1f}% average change probability."
        )

        # Spatial coherence
        expl.append(
            f"3×3 spatial refinement: on average {neigh_avg:.1f}/9 neighbouring "
            f"pixels also flagged as changed — confirming spatial coherence."
        )

        # Improved confidence score (Change 7: 0.7/0.3 weighting)
        expl.append(
            f"Spatial confidence score (0.7 × model probability + "
            f"0.3 × neighbourhood support, before spectral verification): "
            f"{conf_pct:.1f}%."
        )

        # Change 11: NDVI/NDBI verification result
        if verification and verification.get("changed_pixels_checked", 0) > 0:
            expl.append(
                f"NDVI/NDBI spectral cross-check: "
                f"{verification['strongly_verified_pct']:.1f}% of changed pixels "
                f"are strongly supported by spectral evidence. Final confidence "
                f"after verification: {verification['mean_confidence_after_pct']:.1f}% "
                f"(adjusted by {verification['confidence_adjustment_pct']:.1f} points)."
            )

        # Scene coverage
        expl.append(
            f"Changed area covers {change_pct:.2f}% of the analysed scene."
        )

        # Change 1: NDVI evidence
        ndvi_dir  = "decreased" if ndvi_change < 0 else "increased"
        ndvi_pct  = abs(ndvi_change * 100)
        expl.append(
            f"NDVI (Normalised Difference Vegetation Index) {ndvi_dir} "
            f"by {ndvi_pct:.1f}% — indicating "
            f"{'vegetation loss' if ndvi_change < 0 else 'vegetation gain'} "
            f"across the scene."
        )

        ndbi_dir  = "increased" if ndbi_change > 0 else "decreased"
        ndbi_pct  = abs(ndbi_change * 100)
        expl.append(
            f"NDBI (Normalised Difference Built-up Index) {ndbi_dir} "
            f"by {ndbi_pct:.1f}% — "
            f"{'consistent with urban/built-up expansion' if ndbi_change > 0 else 'consistent with reduction in impervious surfaces'}."
        )

        # Dominant transition
        if ts:
            total_ch = int(mask.sum())
            top      = ts[0]
            pct1     = 100.0 * top["pixel_count"] / total_ch
            expl.append(
                f"Dominant transition: {top['label']} "
                f"({pct1:.1f}% of changed pixels)."
            )
            if len(ts) > 1:
                sec  = ts[1]
                pct2 = 100.0 * sec["pixel_count"] / total_ch
                expl.append(
                    f"Secondary transition: {sec['label']} ({pct2:.1f}%)."
                )

        # Change 6 + Change 10: urban expansion + conversion indicator
        if urban_expansion["pixel_count"] > 0:
            expl.append(
                f"Urban/built-up expansion: {urban_expansion['area_ha']:.2f} ha "
                f"of new built-up area detected. "
                f"Urban Expansion Alert triggered."
            )

        return expl

    # ── Change 10: Conversion indicator ──────────────────────────────────────

    def _conversion_indicator(
        self,
        transition_stats: list[dict],
        total_changed: int,
        confidence: float,
    ) -> dict | None:
        """
        Identifies the most significant land-use conversion.
        Uses neutral, scientifically safe language (not 'illegal').
        """
        if not transition_stats or total_changed == 0:
            return None

        # Focus on conversions to Built Area (most significant)
        to_built = [t for t in transition_stats if t["to_class"] == 6]
        if to_built:
            largest = max(to_built, key=lambda t: t["pixel_count"])
            area_ha = largest["pixel_count"] * 100 / 10_000
            return {
                "type":        "Urban Expansion Alert",
                "transition":  largest["label"],
                "area_ha":     round(area_ha, 2),
                "confidence":  round(confidence, 1),
                "description": (
                    f"{largest['from_name']} → Built Area conversion covering "
                    f"{area_ha:.2f} ha with {confidence:.1f}% spatial confidence "
                    f"(post spectral verification). This area warrants further "
                    f"investigation."
                ),
            }

        # Otherwise report the dominant transition
        top = transition_stats[0]
        area_ha = top["pixel_count"] * 100 / 10_000
        if area_ha > 10 and confidence > 60:
            return {
                "type":        "Significant Land-Use Change Detected",
                "transition":  top["label"],
                "area_ha":     round(area_ha, 2),
                "confidence":  round(confidence, 1),
                "description": (
                    f"{top['label']} covering {area_ha:.2f} ha "
                    f"with {confidence:.1f}% spatial confidence "
                    f"(post spectral verification)."
                ),
            }
        return None

    # ── Chunk 15 ──────────────────────────────────────────────────────────────

    def _load_year(self, year: int):
        """
        Loads the (H, W, 10) image stack (8 Sentinel bands + NDVI + NDBI)
        and (H, W) label map for one year, plus the georeferencing transform
        and CRS needed for lat/lon lookups.

        Delegates entirely to utils.data_utils.load_year_data() — the SAME
        function train.py's build_change_pairs() uses — so inference can
        never silently diverge from training in band order, NDVI/NDBI
        formula, or channel count. The only thing done here that
        load_year_data() doesn't already do is reading the georeferencing
        transform/CRS directly from the Sentinel TIF (needed for Chunk 15
        lat/lon, not needed during training).

        Requirement 5 — file resolution now goes through
        storage/object_store.py instead of always assuming a fixed local
        path. In the default DATA_STORAGE_MODE=local this is byte-for-byte
        the same lookup as before (LOCAL_DATA_DIR == self.data_dir). In
        DATA_STORAGE_MODE=object_storage, the sentinel + label TIFFs for
        this year are downloaded once into DATA_CACHE_DIR (preserving the
        same sentinel/label subfolder layout), and load_year_data() is then
        pointed at that cache dir — so data_utils.py itself needed ZERO
        changes.
        """
        sentinel_rel = os.path.join("sentinel", f"VJA_S2_{year}.tif")

        if config.DATA_STORAGE_MODE == "object_storage":
            s_path = object_store.resolve_local_path(sentinel_rel)
            # Pre-fetch the matching label file too (tries "label/" then
            # "labels/", same fallback load_year_data() already does) so
            # it's already cached locally by the time load_year_data() runs.
            label_rel_primary = os.path.join("label", f"VJA_DW_Label_{year}.tif")
            label_rel_fallback = os.path.join("labels", f"VJA_DW_Label_{year}.tif")
            try:
                object_store.resolve_local_path(label_rel_primary)
            except Exception:
                try:
                    object_store.resolve_local_path(label_rel_fallback)
                except Exception as exc:
                    logger.warning("Could not pre-fetch label TIFF for year %d: %s", year, exc)
            effective_data_dir = config.DATA_CACHE_DIR
        else:
            s_path = os.path.join(self.data_dir, sentinel_rel)
            if not os.path.exists(s_path):
                raise FileNotFoundError(f"Sentinel file not found: {s_path}")
            effective_data_dir = self.data_dir

        with rasterio.open(s_path) as src:
            transform = src.transform
            crs       = src.crs

        # Single source of truth for image + label loading. Returns the
        # already-normalized, already-10-channel (8 bands + NDVI + NDBI)
        # image, plus the sanitized label map.
        img, lbl = load_year_data(effective_data_dir, year)

        return img, lbl, transform, crs

    def _load_year_cached(self, year: int):
        """
        Change 20: thin caching wrapper around _load_year().

        Keyed by year (not by year-pair), so if the same year shows up in
        a later request — very common in a dashboard where users step
        through consecutive year pairs (2019→2020, then 2020→2021, ...) —
        it is served from memory instead of re-reading and
        re-normalizing the Sentinel/label TIFs. Bounded to
        YEAR_CACHE_SIZE entries (default 4) to avoid unbounded memory
        growth on a long-running service with many distinct years.
        """
        with self._year_cache_lock:
            cached = self._year_cache.get(year)
        if cached is not None:
            logger.info("Year %d served from in-memory cache", year)
            return cached

        result = self._load_year(year)

        with self._year_cache_lock:
            if len(self._year_cache) >= _YEAR_CACHE_SIZE:
                # Evict oldest entry (simple FIFO — good enough for the
                # small, mostly-sequential access pattern this service sees)
                oldest_key = next(iter(self._year_cache))
                self._year_cache.pop(oldest_key, None)
            self._year_cache[year] = result

        return result

    def _center_latlon(self, transform, H, W, crs):
        try:
            from pyproj import Transformer
            x, y = rio_xy(transform, H // 2, W // 2)
            if crs and crs.to_epsg() != 4326:
                t = Transformer.from_crs(crs.to_epsg(), 4326, always_xy=True)
                lon, lat = t.transform(x, y)
            else:
                lon, lat = x, y
            return float(lat), float(lon)
        except Exception as exc:
            logger.warning("lat/lon failed: %s", exc)
            return None, None

    # ── Chunk 16 already computed in predict_year_pair (area_m2/area_ha) ─────

    # ── Chunk 17 / Change 9: Coloured confidence map ──────────────────────────

    def _make_maps(self, y0, y1, cls_b, cls_a, mask, tm, conf, H, W,
                    transition_color_by_code: dict[int, list[int]] | None = None) -> dict:
        S = self.MAP_SIZE   # (512, 512)
        transition_color_by_code = transition_color_by_code or {}

        # before / after – try real DW colour TIF, fall back to class-colour map
        before_b64 = (self._color_tif(y0, S) or
                      _np_to_b64(self._resize_rgb(self._cls2rgb(cls_b, H, W), S)))
        after_b64  = (self._color_tif(y1, S) or
                      _np_to_b64(self._resize_rgb(self._cls2rgb(cls_a, H, W), S)))

        # change map: red = changed, dark = unchanged
        chg = np.where(mask[:, :, None] == 1,
                       np.array([239, 68, 68],  np.uint8),
                       np.array([ 30, 30, 40],  np.uint8))
        chg = chg.astype(np.uint8)
        change_b64 = _np_to_b64(self._resize_rgb(chg, S))

        # transition map — Change 24: colored deterministically per transition
        # code (see _color_for_transition_code), using the SAME code->color
        # mapping already computed once in predict_year_pair and handed to
        # this method, so the PNG and the `transition_colors` sent to the
        # frontend are guaranteed to be pixel-for-pixel consistent.
        tr_rgb = np.full((H, W, 3), 40, np.uint8)
        for code in np.unique(tm[mask == 1]):
            fc, tc = int(code) // 10, int(code) % 10
            if fc == tc:
                continue
            color = transition_color_by_code.get(int(code)) or _color_for_transition_code(int(code))
            tr_rgb[(mask == 1) & (tm == code)] = color
        trans_b64 = _np_to_b64(self._resize_rgb(tr_rgb, S))

        # Change 9: Coloured confidence map (Red=Low, Yellow=Medium, Green=High)
        conf_rgb  = _confidence_color_map(conf)
        conf_b64  = _np_to_b64(self._resize_rgb(conf_rgb, S))

        return {
            "beforeMap":     before_b64,
            "afterMap":      after_b64,
            "changeMap":     change_b64,
            "transitionMap": trans_b64,
            "confidenceMap": conf_b64,
        }

    def _cls2rgb(self, cls_map: np.ndarray, H: int, W: int) -> np.ndarray:
        rgb = np.zeros((H, W, 3), np.uint8)
        for cid, col in CLASS_COLORS.items():
            rgb[cls_map == cid] = col
        return rgb

    def _resize_rgb(self, arr: np.ndarray, size: tuple) -> np.ndarray:
        pil = Image.fromarray(arr)
        return np.array(pil.resize((size[0], size[1]), Image.NEAREST))

    def _color_tif(self, year: int, size: tuple) -> str | None:
        color_rel = os.path.join("color", f"VJA_DW_Color_{year}.tif")

        if config.DATA_STORAGE_MODE == "object_storage":
            if not object_store.exists(color_rel):
                return None
            try:
                path = object_store.resolve_local_path(color_rel)
            except Exception as exc:
                logger.warning("color TIF fetch failed (%d): %s", year, exc)
                return None
        else:
            path = os.path.join(self.data_dir, color_rel)
            if not os.path.exists(path):
                return None
        try:
            with rasterio.open(path) as src:
                data = src.read()
            if data.shape[0] >= 3:
                rgb = np.transpose(data[:3], (1, 2, 0)).astype(np.uint8)
            else:
                b   = data[0].astype(np.uint8)
                rgb = np.stack([b, b, b], axis=-1)
            pil = Image.fromarray(rgb).resize((size[0], size[1]), Image.NEAREST)
            return _np_to_b64(np.array(pil))
        except Exception as exc:
            logger.warning("color TIF failed (%d): %s", year, exc)
            return None

    # ── helpers ───────────────────────────────────────────────────────────────

    def _class_dist(self, cls_map: np.ndarray) -> dict:
        total = cls_map.size
        return {
            name: {
                "count":      int((cls_map == cid).sum()),
                "percentage": round(float((cls_map == cid).sum() / total * 100), 2),
                "color":      CLASS_COLORS.get(cid, [128, 128, 128]),
            }
            for cid, name in DW_CLASSES.items()
        }


# ── Helper used by predict_api.py ─────────────────────────────────────────────

def get_available_years(data_dir: str) -> list[int]:
    s_dir = os.path.join(data_dir, "sentinel")
    if not os.path.exists(s_dir):
        return []
    years = []
    for f in os.listdir(s_dir):
        if f.startswith("VJA_S2_") and f.endswith(".tif"):
            try:
                years.append(int(f[7:-4]))
            except ValueError:
                pass
    return sorted(years)