"""
inference/model_loader.py
=============================
Requirement 13 — reusable model loader. Loads Siamese + U-Net exactly
once per process (module-level cache below) and keeps them in memory;
every predict_year_pair() call afterwards reuses the already-loaded
models — matching the flow diagram in the spec exactly:

    Application starts -> Connect MongoDB (only if gridfs mode) ->
    Check GridFS/model_registry -> Download model to
    temporary/cache location if necessary -> tf.keras.models.load_model
    -> Keep model in memory -> Predictor ready
    -> all inference requests reuse the already loaded model.

MODEL_STORAGE_MODE="local" (default): loads straight from
LOCAL_MODELS_DIR, byte-for-byte the same lookup predict.py's old
_load_model() did (.keras then .h5). Nothing changes for local dev.

MODEL_STORAGE_MODE="gridfs": resolves via storage/model_store.py,
downloading to MODEL_CACHE_DIR/<version>/ ONLY the first time a given
process needs a given file — subsequent calls in the same process (and
subsequent requests once loaded) hit the in-memory cache below, and even
a fresh process restart reuses the on-disk MODEL_CACHE_DIR copy instead
of re-downloading from GridFS unless it's missing.
"""

from __future__ import annotations

import os
import logging
import threading

import tensorflow as tf

import config
from storage import model_store

logger = logging.getLogger(__name__)

_lock = threading.Lock()
_cache: dict = {}  # {"siamese": <model|None>, "unet": <model|None>}


def _resolve_model_path(stem: str) -> str | None:
    """Returns a local filesystem path to `<stem>.keras` (or `.h5`),
    downloading from GridFS first if needed. Returns None if not found
    in either mode — callers already handle a None model gracefully
    (same as the original _load_model(), which also returned None)."""
    for ext in (".keras", ".h5"):
        filename = f"{stem}{ext}"

        if config.MODEL_STORAGE_MODE == "gridfs":
            cache_path = os.path.join(config.MODEL_CACHE_DIR, config.MODEL_VERSION, filename)
            if os.path.exists(cache_path):
                return cache_path
            try:
                model_store.download_to_path(filename, cache_path)
                return cache_path
            except FileNotFoundError:
                continue  # try the other extension

        else:  # local (default, unchanged behaviour)
            local_path = os.path.join(config.LOCAL_MODELS_DIR, filename)
            if os.path.exists(local_path):
                return local_path

    return None


def load_models():
    """
    Returns (siamese_model, unet_model). Loads + caches them in memory on
    first call; every later call (i.e. every inference request, from any
    GeoTemporalPredictor instance in this process) reuses the cache —
    models are never re-downloaded or re-loaded per request.
    """
    with _lock:
        if "siamese" in _cache and "unet" in _cache:
            return _cache["siamese"], _cache["unet"]

        siamese_path = _resolve_model_path("siamese_model")
        unet_path = _resolve_model_path("unet_model")

        siamese_model = tf.keras.models.load_model(siamese_path, compile=False) if siamese_path else None
        unet_model = tf.keras.models.load_model(unet_path, compile=False) if unet_path else None

        if siamese_model is None:
            logger.warning("Siamese model not found (mode=%s).", config.MODEL_STORAGE_MODE)
        else:
            logger.info("Siamese model loaded from: %s", siamese_path)

        if unet_model is None:
            logger.warning("U-Net model not found (mode=%s).", config.MODEL_STORAGE_MODE)
        else:
            logger.info("U-Net model loaded from: %s", unet_path)

        _cache["siamese"] = siamese_model
        _cache["unet"] = unet_model
        return siamese_model, unet_model


def get_metadata_file(filename: str) -> str | None:
    """
    Resolves an inference-required metadata file (siamese_meta.json,
    unet_meta.json, dataset_stats.json, training_summary.json, ...) the
    same local-vs-gridfs way as the models themselves — Requirement 1.10.
    Cached to disk once per process/version; never re-downloaded on every
    request.
    """
    if config.MODEL_STORAGE_MODE == "gridfs":
        cache_path = os.path.join(config.MODEL_CACHE_DIR, config.MODEL_VERSION, filename)
        if os.path.exists(cache_path):
            return cache_path
        try:
            return model_store.download_to_path(filename, cache_path)
        except FileNotFoundError:
            return None
    else:
        local_path = os.path.join(config.LOCAL_MODELS_DIR, filename)
        return local_path if os.path.exists(local_path) else None


def reset_cache():
    """Testing/ops hook — forces the next load_models() call to re-resolve
    and re-load, e.g. after deploying a new MODEL_VERSION without
    restarting the process. Not called anywhere automatically."""
    with _lock:
        _cache.clear()