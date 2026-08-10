"""
scripts/upload_models_to_gridfs.py
======================================
Requirement 12 — safe, idempotent upload of python-microservice/models/
into MongoDB GridFS.

Run from the python-microservice/ directory:

    python scripts/upload_models_to_gridfs.py

Safe to run multiple times: each file is only (re-)uploaded if it has no
existing model_registry entry for the current MODEL_VERSION, or its
sha256 differs from what's already stored there.
"""

import os
import sys

_THIS_DIR = os.path.dirname(os.path.abspath(__file__))
_ROOT = os.path.dirname(_THIS_DIR)
sys.path.insert(0, _ROOT)

import config
from storage import model_store

# The actual model binaries — tagged with a real modelType so
# model_loader.py / predict.py know what they're loading.
MODEL_FILES = {
    "siamese_model.keras":   ("siamese", "tensorflow"),
    "siamese_encoder.keras": ("siamese_encoder", "tensorflow"),
    "unet_model.keras":      ("unet", "tensorflow"),
}

# Requirement 1.10 — metadata files inference actually reads
# (predict.py's _model_reliability() reads training_summary.json via
# model_loader.get_metadata_file(); the rest are uploaded for
# completeness/provenance and are retrievable the same way if you wire
# them up later).
METADATA_FILES = [
    "siamese_meta.json",
    "siamese_meta.pkl",
    "unet_meta.json",
    "unet_meta.pkl",
    "dataset_stats.json",
    "training_summary.json",
    "siamese_training_log.csv",
    "unet_training_log.csv",
]


def _upload_one(filename: str, model_type: str, framework: str):
    local_path = os.path.join(config.LOCAL_MODELS_DIR, filename)
    if not os.path.exists(local_path):
        print(f"Skipping {filename} — not found at {local_path}")
        return

    print(f"Uploading {filename}...")
    existing = model_store.get_metadata(filename, config.MODEL_VERSION)
    doc = model_store.upload_file_if_changed(
        local_path, filename, model_type, framework, config.MODEL_VERSION
    )

    if existing and existing.get("sha256") == doc["sha256"]:
        print("  Already exists:")
        print(f"  {filename}")
        print("  SHA256 unchanged.\n")
    else:
        print("  Uploaded successfully.")
        print(f"  GridFS ID: {doc['fileId']}\n")


def main():
    if not config.MONGODB_URI:
        print("ERROR: MONGODB_URI is not set. Set it in your .env before running this script.")
        sys.exit(1)

    print(f"Model version : {config.MODEL_VERSION}")
    print(f"Source dir    : {config.LOCAL_MODELS_DIR}")
    print(f"Target DB     : {config.MONGODB_DB_NAME}  (collection: model_registry, bucket: models)\n")

    model_store.ensure_indexes()

    for filename, (model_type, framework) in MODEL_FILES.items():
        _upload_one(filename, model_type, framework)

    for filename in METADATA_FILES:
        _upload_one(filename, "metadata", "n/a")

    print("Done.")


if __name__ == "__main__":
    main()