"""
utils/data_utils.py
===================
Dataset loading, preprocessing, and patch extraction.
This is the shared utility used by both train.py and inference/predict.py.

IMPORTANT — 10-channel feature stack:
  Training was run with PATCH_SIZE=128 and a 10-channel input per date
  (8 raw Sentinel-2 bands + NDVI + NDBI appended as channels 8 and 9),
  confirmed by dataset_stats.json / siamese_meta.json / training_summary.json:
      input_shape:    [128, 128, 10]
      input_channels: 10
      patch_size:     128

  load_year_data() is the SINGLE source of truth for this 10-channel stack.
  Both train.py (via build_change_pairs) and inference/predict.py
  (via GeoTemporalPredictor._load_year) call load_year_data(), so NDVI/NDBI
  are computed identically, in the same band order, in exactly one place —
  there is no separate/duplicate NDVI math anywhere else that could drift
  out of sync with this.
"""

from __future__ import annotations

import os
import logging
import numpy as np
import rasterio

logger = logging.getLogger(__name__)

# ── Dynamic World class definitions ──────────────────────────────────────────
DW_CLASSES: dict[int, str] = {
    0: "Water",
    1: "Trees",
    2: "Grass",
    3: "Flooded Vegetation",
    4: "Crops",
    5: "Shrub & Scrub",
    6: "Built Area",
    7: "Bare Ground",
    8: "Snow & Ice",
}

NUM_CLASSES    = len(DW_CLASSES)   # 9
PATCH_SIZE     = 128               # matches training (dataset_stats.json)
SENTINEL_BANDS = 8                 # raw bands read from the source TIFs
NUM_CHANNELS   = 10                # SENTINEL_BANDS + NDVI + NDBI (the actual model input depth)

# ── Band indices within the raw 8-band Sentinel stack (0-based) ─────────────
# Bands: B2(Blue), B3(Green), B4(Red), B5, B6, B7, B8(NIR), B11(SWIR)
NDVI_RED_IDX  = 2   # B4  – Red
NDVI_NIR_IDX  = 6   # B8  – Near Infrared
NDBI_SWIR_IDX = 7   # B11 – Short-Wave Infrared

# ── Channel indices within the FINAL 10-channel stack ───────────────────────
# (0-7 = raw Sentinel bands, unchanged; 8 = NDVI, 9 = NDBI)
NDVI_CHANNEL_IDX = 8
NDBI_CHANNEL_IDX = 9


def load_tif(path: str) -> np.ndarray:
    with rasterio.open(path) as src:
        data = src.read()
        if data.shape[0] == 1:
            return data[0]
        return np.transpose(data, (1, 2, 0))


def normalize_sentinel(img: np.ndarray) -> np.ndarray:
    img = img.astype(np.float32)
    img = np.where(np.isfinite(img), img, 0.0)
    if img.max() > 10:
        img = img / 10_000.0
    return np.clip(img, 0.0, 1.0)


def sanitize_labels(label: np.ndarray) -> np.ndarray:
    label = label.astype(np.int32)
    return np.where((label >= 0) & (label < NUM_CLASSES), label, -1)


def resize_array(arr: np.ndarray, th: int, tw: int) -> np.ndarray:
    from PIL import Image
    if arr.ndim == 3:
        channels = []
        for c in range(arr.shape[2]):
            pil = Image.fromarray(arr[:, :, c].astype(np.float32))
            pil = pil.resize((tw, th), Image.NEAREST)
            channels.append(np.array(pil, dtype=np.float32))
        return np.stack(channels, axis=2)
    pil = Image.fromarray(arr.astype(np.int32))
    pil = pil.resize((tw, th), Image.NEAREST)
    return np.array(pil, dtype=np.int32)


def compute_ndvi(sentinel_img: np.ndarray) -> np.ndarray:
    """
    NDVI = (NIR - Red) / (NIR + Red + ε)
    sentinel_img: (H, W, >=8) float32, normalized [0,1] 8-band stack.
    Returns (H, W) float32, NaN/Inf-safe (e.g. over true zero-reflectance
    pixels) by routing through np.errstate + nan_to_num rather than relying
    on the epsilon alone.
    """
    red = sentinel_img[:, :, NDVI_RED_IDX].astype(np.float32)
    nir = sentinel_img[:, :, NDVI_NIR_IDX].astype(np.float32)
    with np.errstate(divide="ignore", invalid="ignore"):
        ndvi = (nir - red) / (nir + red + 1e-6)
    return np.nan_to_num(ndvi, nan=0.0, posinf=0.0, neginf=0.0).astype(np.float32)


def compute_ndbi(sentinel_img: np.ndarray) -> np.ndarray:
    """
    NDBI = (SWIR - NIR) / (SWIR + NIR + ε)
    Positive NDBI -> built-up / bare ground.
    sentinel_img: (H, W, >=8) float32, normalized [0,1] 8-band stack.
    """
    swir = sentinel_img[:, :, NDBI_SWIR_IDX].astype(np.float32)
    nir  = sentinel_img[:, :, NDVI_NIR_IDX].astype(np.float32)
    with np.errstate(divide="ignore", invalid="ignore"):
        ndbi = (swir - nir) / (swir + nir + 1e-6)
    return np.nan_to_num(ndbi, nan=0.0, posinf=0.0, neginf=0.0).astype(np.float32)


def append_spectral_indices(sentinel_img: np.ndarray) -> np.ndarray:
    """
    Appends NDVI (channel 8) and NDBI (channel 9) to an 8-band normalized
    Sentinel image, producing the 10-channel stack the models were trained
    on. This is the ONLY place this stacking happens — train.py and
    predict.py both go through load_year_data(), which calls this, so the
    two pipelines can never silently diverge in channel order or count.

    Input : (H, W, 8) float32, already normalize_sentinel()'d to [0,1]
    Output: (H, W, 10) float32
    """
    if sentinel_img.shape[2] < max(NDVI_NIR_IDX, NDBI_SWIR_IDX) + 1:
        raise ValueError(
            f"append_spectral_indices requires at least "
            f"{max(NDVI_NIR_IDX, NDBI_SWIR_IDX) + 1} bands, got "
            f"{sentinel_img.shape[2]}. Check the source Sentinel-2 TIFs."
        )
    ndvi = compute_ndvi(sentinel_img)
    ndbi = compute_ndbi(sentinel_img)
    stacked = np.dstack([sentinel_img, ndvi, ndbi]).astype(np.float32)
    return stacked


def load_year_data(data_dir: str, year: int):
    """
    Returns (sentinel_img, label_img) for a given year.
    sentinel_img : (H, W, 10) float32 [0,1] for bands 0-7, unbounded
                   (typically [-1,1]) for NDVI (ch 8) / NDBI (ch 9)
    label_img    : (H, W)     int32   [-1 .. 8]   (-1 = nodata)
    """
    label_dir  = "label"
    label_path = os.path.join(data_dir, label_dir, f"VJA_DW_Label_{year}.tif")
    if not os.path.exists(label_path):
        label_dir  = "labels"
        label_path = os.path.join(data_dir, label_dir, f"VJA_DW_Label_{year}.tif")

    sentinel_path = os.path.join(data_dir, "sentinel", f"VJA_S2_{year}.tif")

    if not os.path.exists(sentinel_path):
        raise FileNotFoundError(f"Sentinel file not found: {sentinel_path}")
    if not os.path.exists(label_path):
        raise FileNotFoundError(f"Label file not found: {label_path}")

    logger.info("Loading year %d …", year)
    sentinel_img = load_tif(sentinel_path)
    label_img    = load_tif(label_path)

    if sentinel_img.ndim == 2:
        sentinel_img = sentinel_img[:, :, np.newaxis]

    if sentinel_img.shape[:2] != label_img.shape[:2]:
        th, tw       = label_img.shape[:2]
        sentinel_img = resize_array(sentinel_img, th, tw)

    sentinel_img = normalize_sentinel(sentinel_img)

    # ── Append NDVI (ch 8) + NDBI (ch 9) -> (H, W, 10) ─────────────────────
    # Single source of truth shared by train.py and predict.py.
    sentinel_img = append_spectral_indices(sentinel_img)

    label_img = sanitize_labels(label_img)
    return sentinel_img, label_img


def _patch_valid(lbl: np.ndarray) -> bool:
    return bool(np.all(lbl >= 0))


def build_change_pairs(data_dir: str, years: list[int],
                       patch_size: int = PATCH_SIZE, stride: int = 32):
    year_data: dict[int, tuple] = {}
    for yr in years:
        try:
            img, lbl = load_year_data(data_dir, yr)
            year_data[yr] = (img, lbl)
            logger.info("Year %d loaded: img=%s lbl=%s", yr, img.shape, lbl.shape)
        except FileNotFoundError as e:
            logger.warning("Skipping year %d: %s", yr, e)

    avail = sorted(year_data)
    if len(avail) < 2:
        raise RuntimeError(
            f"Need ≥ 2 years of data. Found: {avail}"
        )

    XB, XA, YC, YB, YA = [], [], [], [], []

    for i in range(len(avail) - 1):
        y0, y1         = avail[i], avail[i + 1]
        ib, lb         = year_data[y0]
        ia, la         = year_data[y1]

        H = min(ib.shape[0], ia.shape[0])
        W = min(ib.shape[1], ia.shape[1])
        ib, ia = ib[:H, :W], ia[:H, :W]
        lb, la = lb[:H, :W], la[:H, :W]

        both_valid   = (lb >= 0) & (la >= 0)
        change_mask  = np.where(both_valid, (lb != la).astype(np.int32), -1)

        n_ok = n_skip = 0
        for y in range(0, H - patch_size + 1, stride):
            for x in range(0, W - patch_size + 1, stride):
                pb  = ib[y:y+patch_size, x:x+patch_size]
                pa  = ia[y:y+patch_size, x:x+patch_size]
                lbp = lb[y:y+patch_size, x:x+patch_size]
                lap = la[y:y+patch_size, x:x+patch_size]
                cmp = change_mask[y:y+patch_size, x:x+patch_size]

                if not (_patch_valid(lbp) and _patch_valid(lap) and _patch_valid(cmp)):
                    n_skip += 1
                    continue
                if not (np.isfinite(pb).all() and np.isfinite(pa).all()):
                    n_skip += 1
                    continue

                XB.append(pb);  XA.append(pa)
                YC.append(cmp); YB.append(lbp); YA.append(lap)
                n_ok += 1

        logger.info("  Pair %d→%d: %d valid patches, %d skipped", y0, y1, n_ok, n_skip)

    if not XB:
        raise RuntimeError("No valid patch pairs extracted.")

    X_before = np.array(XB, np.float32)
    X_after  = np.array(XA, np.float32)
    Y_change = np.array(YC, np.int32)
    Y_before = np.array(YB, np.int32)
    Y_after  = np.array(YA, np.int32)

    assert np.isfinite(X_before).all() and np.isfinite(X_after).all()
    assert Y_before.min() >= 0 and Y_before.max() < NUM_CLASSES
    assert Y_after.min()  >= 0 and Y_after.max()  < NUM_CLASSES
    assert set(np.unique(Y_change)).issubset({0, 1})

    logger.info("Dataset: %d pairs, change_rate=%.4f", len(X_before), Y_change.mean())
    return X_before, X_after, Y_change, Y_before, Y_after