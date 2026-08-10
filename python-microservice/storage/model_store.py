"""
storage/model_store.py
==========================
GridFS-backed model registry (Requirement 1).

Two operations, both idempotent:
  upload_file_if_changed()  — used by scripts/upload_models_to_gridfs.py.
                               Skips the upload if a registry entry already
                               exists with a matching sha256 (Req 1.5 / 12.8).
  download_to_path()        — used by inference/model_loader.py to
                               materialize a GridFS-stored file as a real
                               local path (TensorFlow's .keras loader needs
                               an actual file, not a byte stream).

Collection: model_registry (one document per filename+version).
GridFS bucket: "models".
"""

from __future__ import annotations

import hashlib
import logging
import datetime
import os

from bson import ObjectId

from storage import db as mongo
import config

logger = logging.getLogger(__name__)

REGISTRY_COLLECTION = "model_registry"
BUCKET_NAME = "models"


def _sha256_of_file(path: str) -> str:
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(1024 * 1024), b""):
            h.update(chunk)
    return h.hexdigest()


def _registry():
    return mongo.get_db()[REGISTRY_COLLECTION]


def _bucket():
    from gridfs import GridFSBucket
    return GridFSBucket(mongo.get_db(), bucket_name=BUCKET_NAME)


def ensure_indexes():
    """
    Prevents duplicate registry rows for the same filename+version pair.
    Safe to call on every startup — create_index is itself idempotent.
    """
    _registry().create_index(
        [("filename", 1), ("version", 1)],
        unique=True,
        name="filename_version_unique",
    )
    logger.info("model_registry indexes ensured.")


def get_metadata(filename: str, model_version: str | None = None) -> dict | None:
    model_version = model_version or config.MODEL_VERSION
    return _registry().find_one({"filename": filename, "version": model_version})


def upsert_metadata(doc: dict) -> None:
    _registry().update_one(
        {"filename": doc["filename"], "version": doc["version"]},
        {"$set": doc},
        upsert=True,
    )


def upload_file_if_changed(
    local_path: str,
    filename: str,
    model_type: str,
    framework: str = "tensorflow",
    model_version: str | None = None,
) -> dict:
    """
    Uploads local_path into GridFS ONLY if no registry entry exists for
    (filename, version), or the local file's sha256 differs from what's
    already stored — Requirement 1.5 / 12.8. Safe to run repeatedly.
    """
    model_version = model_version or config.MODEL_VERSION
    if not os.path.exists(local_path):
        raise FileNotFoundError(f"Model file not found: {local_path}")

    sha256 = _sha256_of_file(local_path)
    existing = get_metadata(filename, model_version)

    if existing and existing.get("sha256") == sha256 and existing.get("status") == "active":
        logger.info("Unchanged, skipping upload: %s (sha256=%s…)", filename, sha256[:12])
        return existing

    bucket = _bucket()

    # Delete the previous GridFS blob (if any) before uploading the new
    # one, so re-uploading a CHANGED model doesn't leave orphaned binary
    # data behind on every version bump.
    if existing and existing.get("fileId"):
        try:
            bucket.delete(ObjectId(existing["fileId"]))
        except Exception as exc:
            logger.warning("Could not delete previous GridFS file for %s: %s", filename, exc)

    with open(local_path, "rb") as f:
        file_id = bucket.upload_from_stream(
            filename,
            f,
            metadata={"modelType": model_type, "version": model_version, "sha256": sha256},
        )

    doc = {
        "filename": filename,
        "modelType": model_type,
        "version": model_version,
        "sha256": sha256,
        "uploadedAt": datetime.datetime.utcnow(),
        "fileId": str(file_id),
        "framework": framework,
        "status": "active",
    }
    upsert_metadata(doc)
    logger.info("Uploaded %s -> GridFS id=%s", filename, file_id)
    return doc


def download_to_path(filename: str, dest_path: str, model_version: str | None = None) -> str:
    """
    Downloads the registered GridFS file for (filename, version) to
    dest_path (creating parent dirs as needed) and returns dest_path.
    Raises FileNotFoundError if no registry entry exists.
    """
    model_version = model_version or config.MODEL_VERSION
    meta = get_metadata(filename, model_version)
    if not meta:
        raise FileNotFoundError(
            f"No GridFS registry entry for '{filename}' (version={model_version}). "
            f"Run scripts/upload_models_to_gridfs.py first."
        )

    os.makedirs(os.path.dirname(dest_path), exist_ok=True)
    with open(dest_path, "wb") as f:
        _bucket().download_to_stream(ObjectId(meta["fileId"]), f)
    logger.info("Downloaded %s from GridFS -> %s", filename, dest_path)
    return dest_path