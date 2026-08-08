const express = require("express");
const router = express.Router();
const { verifyToken } = require("../middleware/authMiddleware");
const {
  saveAnalysis,
  getUserHistory,
  getAnalysisById,
  deleteAnalysis,
} = require("../controllers/historyController");

// ── All history routes require authentication ────────────────────────────────
// req.user.uid (attached by verifyToken) scopes every read/write to the
// signed-in account — no endpoint here can touch another user's data.
router.use(verifyToken);

// POST /api/history/save
router.post("/save", saveAnalysis);

// GET /api/history  (supports ?page=&limit=&year=)
router.get("/", getUserHistory);

// GET /api/history/:id
router.get("/:id", getAnalysisById);

// DELETE /api/history/:id
router.delete("/:id", deleteAnalysis);

module.exports = router;