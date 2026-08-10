"""
storage/object_store.py
===========================
Requirement 5 — abstracts TIFF/input-file access so inference doesn't
depend on a fixed local (Windows) path in production.

DATA_STORAGE_MODE="local" (default):
    Returns a path directly under LOCAL_DATA_DIR — EXACTLY what
    predict.py already did (python-microservice/data/sentinel/...,
    .../label/...). Nothing changes for local development.

DATA_STORAGE_MODE="object_storage":
    Downloads (once) the object at that same relative key from an
    S3-compatible bucket into DATA_CACHE_DIR — preserving the same
    "sentinel/VJA_S2_2023.tif" subfolder layout — and returns that local
    cached path. rasterio/GDAL need a real filesystem path (or a GDAL
    vsi* virtual path); downloading once and caching is the simplest
    approach that works with ANY S3-compatible provider (AWS S3, MinIO,
    Wasabi, Cloudflare R2, etc.) without extra native dependencies.

MongoDB does NOT store the TIFF binaries themselves (per Requirement 5 —
"MongoDB should store metadata/references... not put huge TIFF binaries
into normal MongoDB documents"). Only the object storage bucket holds
the actual files; this module is the only thing that talks to it.
"""

from __future__ import annotations

import os
import logging

import config

logger = logging.getLogger(__name__)

_s3_client = None


def _get_s3_client():
    global _s3_client
    if _s3_client is None:
        import boto3
        _s3_client = boto3.client(
            "s3",
            endpoint_url=config.OBJECT_STORAGE_ENDPOINT or None,
            aws_access_key_id=config.OBJECT_STORAGE_ACCESS_KEY or None,
            aws_secret_access_key=config.OBJECT_STORAGE_SECRET_KEY or None,
            region_name=config.OBJECT_STORAGE_REGION,
        )
    return _s3_client


def resolve_local_path(relative_path: str) -> str:
    """
    relative_path is the SAME relative path predict.py already builds
    internally, e.g. "sentinel/VJA_S2_2023.tif" or "label/VJA_DW_Label_2023.tif".

    Returns a real local filesystem path — either directly under
    LOCAL_DATA_DIR (local mode) or a cached download from the object
    storage bucket (object_storage mode). Callers don't need to know
    which mode is active.
    """
    if config.DATA_STORAGE_MODE == "object_storage":
        cache_path = os.path.join(config.DATA_CACHE_DIR, relative_path)
        if os.path.exists(cache_path):
            return cache_path

        if not config.OBJECT_STORAGE_BUCKET:
            raise RuntimeError(
                "DATA_STORAGE_MODE=object_storage but OBJECT_STORAGE_BUCKET is not set."
            )

        os.makedirs(os.path.dirname(cache_path), exist_ok=True)
        client = _get_s3_client()
        logger.info(
            "Downloading s3://%s/%s -> %s",
            config.OBJECT_STORAGE_BUCKET, relative_path, cache_path,
        )
        client.download_file(config.OBJECT_STORAGE_BUCKET, relative_path, cache_path)
        return cache_path

    # local (default) — unchanged local-dev behaviour
    local_path = os.path.join(config.LOCAL_DATA_DIR, relative_path)
    if not os.path.exists(local_path):
        raise FileNotFoundError(local_path)
    return local_path


def exists(relative_path: str) -> bool:
    """Best-effort existence check WITHOUT downloading, used by optional
    layers like the color TIF (_color_tif in predict.py) that already
    tolerate a missing file by returning None."""
    if config.DATA_STORAGE_MODE == "object_storage":
        cache_path = os.path.join(config.DATA_CACHE_DIR, relative_path)
        if os.path.exists(cache_path):
            return True
        try:
            client = _get_s3_client()
            client.head_object(Bucket=config.OBJECT_STORAGE_BUCKET, Key=relative_path)
            return True
        except Exception:
            return False
    return os.path.exists(os.path.join(config.LOCAL_DATA_DIR, relative_path))