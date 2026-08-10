const express     = require("express");
const router      = express.Router();
const rateLimit   = require("express-rate-limit");
const { verifyToken }        = require("../middleware/authMiddleware");
const { analyze, getAnalysisStatus, getYears, mlHealth, getResult } = require("../controllers/mlController");

// Allow 10 analysis requests per user per 15 min — inference is expensive
const analyzeLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  keyGenerator: (req) => req.user?.uid || req.ip,
  message: {
    success: false,
    message: "Too many analysis requests. Please wait 15 minutes.",
  },
  standardHeaders: true,
  legacyHeaders:   false,
});

// ── All ML routes require authentication ────────────────────────────────────
router.use(verifyToken);

// POST /api/ml/analyze
// Requirement 2/3/4/8/9 — now checks/claims the exact year-pair cache
// before ever calling Python. Response has one of three shapes:
//   { cached: true,  status: "cached",  result }        -> already computed
//   { cached: false, status: "running", jobId|null }     -> someone else already running it
//   { cached: false, status: "started", jobId }           -> this request just started it
router.post("/analyze", analyzeLimiter, analyze);

// GET  /api/ml/analysis/:analysisId
// NEW — Requirement 8/9. Poll/attach to an in-flight or already-completed
// exact year-pair analysis without starting a new inference job.
router.get("/analysis/:analysisId", getAnalysisStatus);

// GET  /api/ml/years
router.get("/years", getYears);

// GET  /api/ml/health
router.get("/health", mlHealth);

// GET  /api/ml/result/:jobId  — Prompt 2 REST fallback for the socket stream
router.get("/result/:jobId", getResult);

module.exports = router;