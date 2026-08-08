const express     = require("express");
const router      = express.Router();
const rateLimit   = require("express-rate-limit");
const { verifyToken }        = require("../middleware/authMiddleware");
const { analyze, getYears, mlHealth, getResult } = require("../controllers/mlController");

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
router.post("/analyze", analyzeLimiter, analyze);

// GET  /api/ml/years
router.get("/years", getYears);

// GET  /api/ml/health
router.get("/health", mlHealth);

// GET  /api/ml/result/:jobId  — Prompt 2 REST fallback for the socket stream
router.get("/result/:jobId", getResult);

module.exports = router;