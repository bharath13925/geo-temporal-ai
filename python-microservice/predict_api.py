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
import numpy as np

os.environ["TF_CPP_MIN_LOG_LEVEL"] = "3"

from flask import Flask, request, jsonify
from flask_cors import CORS

_THIS_DIR   = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, _THIS_DIR)

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
)
logger = logging.getLogger(__name__)

# ── Config ────────────────────────────────────────────────────────────────────
DATA_DIR   = os.environ.get("DATA_DIR",   os.path.join(_THIS_DIR, "data"))
MODELS_DIR = os.environ.get("MODELS_DIR", os.path.join(_THIS_DIR, "models"))
PORT       = int(os.environ.get("PYTHON_PORT", 5001))

app = Flask(__name__)
CORS(app)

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


@app.post("/predict")
def predict():
    try:
        body       = request.get_json(force=True)
        year_start = int(body.get("year_start") or body.get("startYear"))
        year_end   = int(body.get("year_end")   or body.get("endYear"))

        if year_start >= year_end:
            return jsonify({
                "success": False,
                "error":   "year_start must be less than year_end"
            }), 400

        predictor = get_predictor()
        result    = predictor.predict_year_pair(year_start, year_end)
        result    = _to_python(result)

        return jsonify({"success": True, "result": result})

    except ValueError as e:
        return jsonify({"success": False, "error": f"Invalid years: {e}"}), 400
    except FileNotFoundError as e:
        return jsonify({"success": False, "error": f"Data not found: {e}"}), 404
    except RuntimeError as e:
        return jsonify({"success": False, "error": str(e)}), 500
    except Exception as e:
        import traceback
        logger.error(traceback.format_exc())
        return jsonify({"success": False, "error": str(e)}), 500


if __name__ == "__main__":
    logger.info(f"Starting Python microservice on port {PORT}")
    logger.info(f"  DATA_DIR  : {DATA_DIR}")
    logger.info(f"  MODELS_DIR: {MODELS_DIR}")
    app.run(host="0.0.0.0", port=PORT, debug=False)