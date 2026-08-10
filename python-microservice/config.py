"""
config.py
============
Single source of truth for every environment-driven setting used by the
GridFS model storage, object-storage TIFF abstraction, and the
local-vs-production switches (Requirement 11 / 16).

DESIGN RULE: every default here reproduces your EXISTING local-dev
behaviour exactly (models/ and data/ read straight from
python-microservice/, no Mongo required) — you only need to set anything
in production. Nothing here hardcodes a Windows path; MODELS_DIR/DATA_DIR
(the env vars predict_api.py already used) are still honored as aliases
so nothing that already worked breaks.

CHANGE: now loads python-microservice/.env automatically via
python-dotenv (if installed and the file exists), so you don't have to
manually `$env:VAR=...` every PowerShell session. Falls back silently
to whatever's already in the process environment if python-dotenv isn't
installed — this was purely additive, nothing below it changed.
"""

import os

_THIS_DIR = os.path.dirname(os.path.abspath(__file__))

try:
    from dotenv import load_dotenv
    load_dotenv(os.path.join(_THIS_DIR, ".env"))
except ImportError:
    # python-dotenv not installed — fine, just rely on env vars already
    # set in the shell/process (e.g. exported manually, or via Docker
    # env_file / a process manager). Nothing else here depends on it.
    pass


def _env_bool(name: str, default: bool) -> bool:
    val = os.environ.get(name)
    if val is None:
        return default
    return val.strip().lower() in ("1", "true", "yes", "on")


# ── MongoDB (used only by storage/db.py — GridFS model registry) ────────────
MONGODB_URI = os.environ.get("MONGODB_URI", "")
MONGODB_DB_NAME = os.environ.get("MONGODB_DB_NAME", "geotemporal_ai")

# ── Versioning (Requirement 4 — cache-key correctness across model/pipeline
#    changes). Node's services/analysisCache.js must use the SAME values —
#    set MODEL_VERSION/PIPELINE_VERSION identically in both services' .env.
MODEL_VERSION = os.environ.get("MODEL_VERSION", "v1")
PIPELINE_VERSION = os.environ.get("PIPELINE_VERSION", "v1")

# ── Model storage mode ───────────────────────────────────────────────────────
#   "local"  (default) — unchanged: read straight from LOCAL_MODELS_DIR,
#            exactly like the project already did. No Mongo needed.
#   "gridfs" — production: resolve/download from MongoDB GridFS via
#            storage/model_store.py + inference/model_loader.py, cached to
#            MODEL_CACHE_DIR on first use per process.
MODEL_STORAGE_MODE = os.environ.get("MODEL_STORAGE_MODE", "local").strip().lower()

# LOCAL_MODELS_DIR also honors the OLD "MODELS_DIR" env var name so nothing
# that was already configured with it silently stops working.
LOCAL_MODELS_DIR = os.environ.get(
    "LOCAL_MODELS_DIR",
    os.environ.get("MODELS_DIR", os.path.join(_THIS_DIR, "models")),
)
MODEL_CACHE_DIR = os.environ.get("MODEL_CACHE_DIR", os.path.join(_THIS_DIR, ".model_cache"))

# ── Data (TIFF) storage mode ─────────────────────────────────────────────────
#   "local"           (default) — unchanged: LOCAL_DATA_DIR, same as before.
#   "object_storage"  — production: read via storage/object_store.py from an
#            S3-compatible bucket, cached locally to DATA_CACHE_DIR on first
#            use (rasterio/GDAL need a real filesystem path).
DATA_STORAGE_MODE = os.environ.get("DATA_STORAGE_MODE", "local").strip().lower()

LOCAL_DATA_DIR = os.environ.get(
    "LOCAL_DATA_DIR",
    os.environ.get("DATA_DIR", os.path.join(_THIS_DIR, "data")),
)
DATA_CACHE_DIR = os.environ.get("DATA_CACHE_DIR", os.path.join(_THIS_DIR, ".data_cache"))

# ── Object storage (S3-compatible: AWS S3, MinIO, Wasabi, R2, ...) ─────────
OBJECT_STORAGE_ENDPOINT = os.environ.get("OBJECT_STORAGE_ENDPOINT", "")  # blank = real AWS S3
OBJECT_STORAGE_BUCKET = os.environ.get("OBJECT_STORAGE_BUCKET", "")
OBJECT_STORAGE_ACCESS_KEY = os.environ.get("OBJECT_STORAGE_ACCESS_KEY", "")
OBJECT_STORAGE_SECRET_KEY = os.environ.get("OBJECT_STORAGE_SECRET_KEY", "")
OBJECT_STORAGE_REGION = os.environ.get("OBJECT_STORAGE_REGION", "us-east-1")

PYTHON_PORT = int(os.environ.get("PYTHON_PORT", 5001))