/**
 * mlController.js
 * ===============
 * Chunk 7 — Node.js bridge between React frontend and Python microservice.
 *
 * Routes:
 *   POST  /api/ml/analyze        { startYear, endYear }  → full inference result
 *   GET   /api/ml/years                                  → available years list
 *   GET   /api/ml/health                                 → python service health
 */

const axios = require("axios");

const PYTHON_BASE =
  process.env.PYTHON_API_URL || "http://localhost:5001";

const python = axios.create({
  baseURL: PYTHON_BASE,
  timeout: 9000_000,          // 5 min — inference can be slow on CPU
});

// ── POST /api/ml/analyze ─────────────────────────────────────────────────────
const analyze = async (req, res) => {
  try {
    const { startYear, endYear } = req.body;

    // Validate
    if (!startYear || !endYear) {
      return res.status(400).json({
        success: false,
        message: "startYear and endYear are required.",
      });
    }

    const sy = parseInt(startYear, 10);
    const ey = parseInt(endYear,   10);

    if (isNaN(sy) || isNaN(ey)) {
      return res.status(400).json({
        success: false,
        message: "startYear and endYear must be integers.",
      });
    }

    if (sy >= ey) {
      return res.status(400).json({
        success: false,
        message: "startYear must be less than endYear.",
      });
    }

    if (sy < 2017 || ey > 2025) {
      return res.status(400).json({
        success: false,
        message: "Years must be in the range 2017 – 2025.",
      });
    }

    // Forward to Python microservice
    const { data } = await python.post("/predict", {
      year_start: sy,
      year_end:   ey,
    });

    if (!data.success) {
      return res.status(502).json({
        success: false,
        message: data.error || "Python microservice returned an error.",
      });
    }

    return res.status(200).json({
      success: true,
      result:  data.result,
    });
  } catch (err) {
    if (err.code === "ECONNREFUSED" || err.code === "ENOTFOUND") {
      return res.status(503).json({
        success: false,
        message:
          "Python microservice is unavailable. Make sure predict_api.py is running.",
      });
    }
    if (err.response) {
      return res.status(err.response.status || 502).json({
        success: false,
        message:
          err.response.data?.error || "Python microservice error.",
      });
    }
    console.error("analyze error:", err.message);
    return res.status(500).json({
      success: false,
      message: "Internal server error during analysis.",
    });
  }
};

// ── GET /api/ml/years ─────────────────────────────────────────────────────────
const getYears = async (_req, res) => {
  try {
    const { data } = await python.get("/years");
    return res.status(200).json(data);
  } catch (err) {
    if (err.code === "ECONNREFUSED") {
      // Fallback — return default years so the UI still works
      return res.status(200).json({
        success: true,
        years:   [2017, 2018, 2019, 2020, 2021, 2022, 2023, 2024, 2025],
        note:    "Python service offline; using default year list.",
      });
    }
    console.error("getYears error:", err.message);
    return res.status(500).json({ success: false, message: "Could not fetch years." });
  }
};

// ── GET /api/ml/health ────────────────────────────────────────────────────────
const mlHealth = async (_req, res) => {
  try {
    const { data } = await python.get("/health");
    return res.status(200).json({ success: true, python: data });
  } catch {
    return res.status(503).json({
      success: false,
      message: "Python microservice is not reachable.",
    });
  }
};

module.exports = { analyze, getYears, mlHealth };