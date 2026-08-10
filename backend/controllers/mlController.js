/**
 * mlController.js
 * ===============
 * Chunk 7 — Node.js bridge between React frontend and Python microservice.
 *
 * Routes:
 *   POST  /api/ml/analyze              { startYear, endYear }  → cached result OR new/attached job
 *   GET   /api/ml/analysis/:analysisId → status/result of one cache entry (poll/attach)
 *   GET   /api/ml/years                                        → available years list
 *   GET   /api/ml/health                                       → python service health
 *   GET   /api/ml/result/:jobId                                → REST fallback for socket result
 *
 * CHANGE — Requirement 2/3/4/8 (exact year-pair result cache):
 * analyze() now consults services/analysisCache.js BEFORE ever calling
 * the Python microservice:
 *
 *   - a COMPLETED record exists for this exact (years + modelVersion +
 *     pipelineVersion) combination -> returned immediately, Python is
 *     never called (Case B). No Siamese CNN, no U-Net, no map
 *     regeneration.
 *   - a RUNNING record already exists (another request beat this one to
 *     it) -> Python is never called a second time (Requirement 8); the
 *     caller is told to attach/poll instead of starting a duplicate job.
 *   - otherwise this request "claims" the analysis (flips it to
 *     "running") and is the ONE request that calls Python (Case A /
 *     Case C, or a retry of a previously-failed analysis —
 *     Requirement 15).
 *
 * The actual "mark completed / mark failed" transition happens in
 * sockets/mlSocketRelay.js when Python's "complete" event comes back —
 * that is the single place that knows a job's true final outcome,
 * independent of which HTTP request originally started it or whether
 * that request's connection is even still open.
 *
 * Everything else in this file (validation, /years, /health, /result)
 * is UNCHANGED from before.
 */

const axios = require("axios");
const {
  claimAnalysis,
  attachJobId,
  markFailedById,
  getById,
} = require("../services/analysisCache");

const PYTHON_BASE =
  process.env.PYTHON_API_URL || "http://localhost:5001";

const python = axios.create({
  baseURL: PYTHON_BASE,
  timeout: 9000_000,          // 5 min — inference can be slow on CPU
});

// ── POST /api/ml/analyze ─────────────────────────────────────────────────────
const analyze = async (req, res) => {
  try {
    const { startYear, endYear, projectId } = req.body;

    // Validate — unchanged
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

    // ── Requirement 2/3/4/8 — exact year-pair cache check/claim ───────────
    const { claimed, doc } = await claimAnalysis({
      projectId,
      startYear: sy,
      endYear: ey,
      requestedBy: req.user?.uid,
    });

    if (!claimed && doc.status === "completed") {
      // Case B — already analyzed with the CURRENT model/pipeline
      // version. No Siamese CNN, no U-Net, no map regeneration.
      return res.status(200).json({
        success: true,
        status: "cached",
        cached: true,
        analysisId: doc._id,
        result: doc.result,
      });
    }

    if (!claimed && doc.status === "running") {
      // Requirement 8 — someone else is already computing this exact
      // pair. Never start a second inference job for the same
      // analysisKey.
      return res.status(200).json({
        success: true,
        status: "running",
        cached: false,
        analysisId: doc._id,
        jobId: doc.jobId || null,
        message: doc.jobId
          ? "This exact year pair is already being analyzed. Subscribe to Socket.IO room `jobId` for live progress."
          : "This exact year pair is already being analyzed. Poll GET /api/ml/analysis/:analysisId until a jobId is attached.",
      });
    }

    // ── claimed === true — this request OWNS the analysis; run
    //    inference exactly once (Case A / Case C / retry after a
    //    previous failure).
    let data;
    try {
      ({ data } = await python.post("/predict", {
        year_start: sy,
        year_end:   ey,
      }));
    } catch (pyErr) {
      await markFailedById(doc._id, pyErr.message || "Python microservice unreachable.");
      throw pyErr;
    }

    if (!data.success) {
      await markFailedById(doc._id, data.error || "Python microservice returned an error.");
      return res.status(502).json({
        success: false,
        message: data.error || "Python microservice returned an error.",
      });
    }

    // Remember which python job this analysis record maps to, so
    // mlSocketRelay.js can mark it completed/failed when the "complete"
    // event comes back, and so a duplicate request can attach to it.
    await attachJobId(doc._id, data.job_id);

    return res.status(202).json({
      success: true,
      status: "started",
      cached: false,
      analysisId: doc._id,
      jobId:   data.job_id,
      message: "Analysis started. Subscribe to Socket.IO room `jobId` for live progress.",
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

// ── GET /api/ml/analysis/:analysisId ────────────────────────────────────────
// NEW — Requirement 8/9. Lets a client that received
// {status:"running", jobId:null} poll until the owning request attaches
// a jobId (or the analysis finishes/fails), without starting a new
// inference job. Also usable generally to check on any analysisId.
const getAnalysisStatus = async (req, res) => {
  try {
    const { analysisId } = req.params;
    const doc = await getById(analysisId);
    if (!doc) {
      return res.status(404).json({ success: false, message: "Analysis not found." });
    }
    return res.status(200).json({
      success: true,
      status: doc.status, // pending | running | completed | failed
      analysisId: doc._id,
      jobId: doc.jobId || null,
      result: doc.status === "completed" ? doc.result : undefined,
      errorMessage: doc.status === "failed" ? doc.errorMessage : undefined,
    });
  } catch (err) {
    console.error("getAnalysisStatus error:", err.message);
    return res.status(500).json({ success: false, message: "Could not fetch analysis status." });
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

// ── GET /api/ml/result/:jobId ───────────────────────────────────────────────
// Prompt 2 REST fallback — used if the frontend's Socket.IO connection
// dropped/reconnected mid-run and it needs to check whether a job it
// already started has since finished, instead of losing the result.
const getResult = async (req, res) => {
  try {
    const { jobId } = req.params;
    const { data } = await python.get(`/result/${jobId}`);
    return res.status(200).json(data);
  } catch (err) {
    if (err.response?.status === 404) {
      return res.status(404).json({ success: false, message: "Unknown or expired job." });
    }
    console.error("getResult error:", err.message);
    return res.status(500).json({ success: false, message: "Could not fetch job result." });
  }
};

module.exports = { analyze, getAnalysisStatus, getYears, mlHealth, getResult };