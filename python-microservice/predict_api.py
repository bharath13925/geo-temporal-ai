"""
predict_api.py
==============
Flask REST API that wraps the GeoTemporalPredictor.
Node.js backend calls this via HTTP (not subprocess).

Endpoints:
  POST /predict        { year_start, year_end }  → full inference result
  GET  /years          → list of available years
  GET  /health         → health check
"""

import os
import sys
import json
import logging
import uuid
import threading
import time
import numpy as np

os.environ["TF_CPP_MIN_LOG_LEVEL"] = "3"

from flask import Flask, request, jsonify
from flask_cors import CORS
from flask_socketio import SocketIO, join_room
from export_api import export_bp

_THIS_DIR   = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, _THIS_DIR)

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
)
logger = logging.getLogger(__name__)

# ── Config ────────────────────────────────────────────────────────────────────
# Requirement 11/16 — config.py is now the single source of truth for
# these paths (it still honors the old DATA_DIR/MODELS_DIR env var names,
# so nothing already configured with them breaks). DATA_DIR/MODELS_DIR
# stay as local aliases used when *_STORAGE_MODE=local (the default).
import config as _config

DATA_DIR   = _config.LOCAL_DATA_DIR
MODELS_DIR = _config.LOCAL_MODELS_DIR
PORT       = _config.PYTHON_PORT

app = Flask(__name__)
CORS(app)

# Requirement 1 — if models/metadata come from GridFS, make sure the
# model_registry has its uniqueness index. Wrapped in try/except so local
# dev (MODEL_STORAGE_MODE=local, no MONGODB_URI set) never fails startup
# over this — it's a no-op unless GridFS is actually in play.
if _config.MODEL_STORAGE_MODE == "gridfs":
    try:
        from storage import model_store as _model_store
        _model_store.ensure_indexes()
    except Exception as exc:
        logger.warning("Could not ensure model_registry indexes at startup: %s", exc)

# Prompt 2 — Live progress over WebSockets.
# async_mode="threading" keeps this compatible with plain `flask run` / gunicorn
# sync workers (no eventlet/gevent required). For higher concurrency in
# production, install eventlet and switch async_mode="eventlet".
socketio = SocketIO(app, cors_allowed_origins="*", async_mode="threading")

# Prompt 9 — GeoTIFF / Shapefile export endpoints (see export_api.py).
# Purely reads an already-computed `result` from the request body; never
# touches the predictor or re-runs inference.
app.register_blueprint(export_bp)

# In-memory job store: job_id -> {status, result, error, stage_index, started_at}
# A REST fallback (GET /result/<job_id>) reads this too, in case a client
# missed the socket "complete" event (e.g. reconnect mid-run).
_jobs: dict[str, dict] = {}
_jobs_lock = threading.Lock()

# Stage labels kept in sync with predict.py's _emit() call order /
# frontend's PIPELINE_STAGES — used only for the human-readable "stage"
# field sent alongside stage_index so the frontend doesn't need its own
# copy hardcoded in two places if it doesn't want one.
STAGE_LABELS = [
    "Loading Sentinel Images",
    "Loading Dynamic World Labels",
    "Running Siamese CNN",
    "Running U-Net",
    "Transition Detection",
    "Spatial Refinement (3x3)",
    "Fuzzy Confidence",
    "NDVI/NDBI Verification",
    "Explainable AI",
    "Generating Maps",
    "Preparing Report",
    "Sending Results",
]

# ── Lazy-load predictor (heavy — loads TF models once) ───────────────────────
_predictor = None

def get_predictor():
    global _predictor
    if _predictor is None:
        logger.info("Loading GeoTemporalPredictor (first request)...")
        from inference.predict import GeoTemporalPredictor
        _predictor = GeoTemporalPredictor(
            models_dir=MODELS_DIR,
            data_dir=DATA_DIR,
        )
        logger.info("Predictor ready.")
    return _predictor


# ── Numpy → Python serialization ─────────────────────────────────────────────
def _to_python(obj):
    if isinstance(obj, np.integer):
        return int(obj)
    if isinstance(obj, np.floating):
        return float(obj)
    if isinstance(obj, np.ndarray):
        return obj.tolist()
    if isinstance(obj, dict):
        return {k: _to_python(v) for k, v in obj.items()}
    if isinstance(obj, (list, tuple)):
        return [_to_python(i) for i in obj]
    return obj


# ── Routes ────────────────────────────────────────────────────────────────────
@app.get("/health")
def health():
    return jsonify({"status": "ok", "models_dir": MODELS_DIR, "data_dir": DATA_DIR})


@app.get("/years")
def available_years():
    try:
        from inference.predict import get_available_years
        years = get_available_years(DATA_DIR)
        return jsonify({"success": True, "years": years})
    except Exception as e:
        logger.error(f"/years error: {e}")
        return jsonify({"success": False, "error": str(e)}), 500


def _run_prediction_job(job_id: str, year_start: int, year_end: int):
    """Runs on a background task (Prompt 2). Emits 'progress' after every
    pipeline stage, then 'complete' with the full result — same JSON shape
    /predict used to return synchronously, nothing in the payload changed."""

    def progress_callback(stage_index: int):
        with _jobs_lock:
            if job_id in _jobs:
                _jobs[job_id]["stage_index"] = stage_index
        socketio.emit("progress", {
            "job_id":      job_id,
            "stage_index": stage_index,
            "stage":       STAGE_LABELS[stage_index] if stage_index < len(STAGE_LABELS) else None,
            "timestamp":   time.time(),
        }, room=job_id)

    try:
        predictor = get_predictor()
        result = predictor.predict_year_pair(
            year_start, year_end, progress_callback=progress_callback
        )
        result = _to_python(result)

        # Stage 11: Sending Results — fired once the payload is ready to ship.
        progress_callback(11)

        with _jobs_lock:
            _jobs[job_id] = {
                "status": "done", "result": result, "error": None,
                "stage_index": 11, "started_at": _jobs.get(job_id, {}).get("started_at"),
            }
        socketio.emit("complete", {"job_id": job_id, "success": True, "result": result}, room=job_id)

    except Exception as e:
        import traceback
        logger.error(traceback.format_exc())
        with _jobs_lock:
            _jobs[job_id] = {
                "status": "error", "result": None, "error": str(e),
                "stage_index": _jobs.get(job_id, {}).get("stage_index", 0),
                "started_at": _jobs.get(job_id, {}).get("started_at"),
            }
        socketio.emit("complete", {"job_id": job_id, "success": False, "error": str(e)}, room=job_id)


@app.post("/predict")
def predict():
    """
    Prompt 2 change: this no longer blocks for the full 20-30 minute run.
    It validates inputs, starts the inference in a background task, and
    returns a job_id immediately (202). Progress streams over Socket.IO
    on room=job_id ("progress" events, then one "complete" event with the
    exact same `result` shape the old synchronous response used).

    GET /result/<job_id> is a REST fallback for clients that missed the
    socket "complete" event (e.g. a page reload mid-run).
    """
    try:
        body       = request.get_json(force=True)
        year_start = int(body.get("year_start") or body.get("startYear"))
        year_end   = int(body.get("year_end")   or body.get("endYear"))

        if year_start >= year_end:
            return jsonify({
                "success": False,
                "error":   "year_start must be less than year_end"
            }), 400

        job_id = str(uuid.uuid4())
        with _jobs_lock:
            _jobs[job_id] = {
                "status": "running", "result": None, "error": None,
                "stage_index": 0, "started_at": time.time(),
            }

        socketio.start_background_task(_run_prediction_job, job_id, year_start, year_end)

        return jsonify({"success": True, "job_id": job_id}), 202

    except ValueError as e:
        return jsonify({"success": False, "error": f"Invalid years: {e}"}), 400
    except Exception as e:
        import traceback
        logger.error(traceback.format_exc())
        return jsonify({"success": False, "error": str(e)}), 500


@app.get("/result/<job_id>")
def get_result(job_id):
    with _jobs_lock:
        job = _jobs.get(job_id)
    if not job:
        return jsonify({"success": False, "message": "Unknown or expired job_id."}), 404
    return jsonify({
        "success":     job["status"] == "done",
        "status":      job["status"],           # running | done | error
        "stage_index": job.get("stage_index"),
        "result":      job.get("result"),
        "error":       job.get("error"),
    })


@socketio.on("join")
def on_join(data):
    """Frontend (relayed via Node — see mlSocketRelay.js) joins the room
    for its job_id right after POST /predict returns, so it receives every
    'progress'/'complete' event for that specific run."""
    job_id = (data or {}).get("job_id")
    if job_id:
        join_room(job_id)
        logger.info("Socket joined room %s", job_id)


if __name__ == "__main__":
    logger.info(f"Starting Python microservice on port {PORT}")
    logger.info(f"  DATA_DIR  : {DATA_DIR}")
    logger.info(f"  MODELS_DIR: {MODELS_DIR}")
    # socketio.run replaces app.run — required so Socket.IO's event loop
    # and Flask's HTTP routes share the same server process/port.
    socketio.run(app, host="0.0.0.0", port=PORT, debug=False, allow_unsafe_werkzeug=True)