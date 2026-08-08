const express = require("express");
const router = express.Router();
const rateLimit = require("express-rate-limit");
const { verifyToken } = require("../middleware/authMiddleware");
const { exportGeoTiff, exportShapefile } = require("../controllers/exportController");

// Exports are cheap (no inference), but still cap them per-user to avoid
// someone scripting repeated large-file generation.
const exportLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  keyGenerator: (req) => req.user?.uid || req.ip,
  message: { success: false, message: "Too many export requests. Please wait a few minutes." },
  standardHeaders: true,
  legacyHeaders: false,
});

// ── All export routes require authentication ──────────────────────────────
router.use(verifyToken);
router.use(exportLimiter);

// POST /api/export/geotiff    body: { result, layer }
router.post("/geotiff", exportGeoTiff);

// POST /api/export/shapefile  body: { result }
router.post("/shapefile", exportShapefile);

module.exports = router;