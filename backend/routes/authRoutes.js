const express = require("express");
const router = express.Router();
const rateLimit = require("express-rate-limit");
const { verifyToken } = require("../middleware/authMiddleware");
const {
  signup,
  login,
  getProfile,
  googleAuth,
  logout,
} = require("../controllers/authController");

// ─── Rate limiters ────────────────────────────────────────────────────────────
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 20,
  message: { success: false, message: "Too many requests. Please try again later." },
  standardHeaders: true,
  legacyHeaders: false,
});

// ─── Public routes ────────────────────────────────────────────────────────────
// POST /api/auth/signup
router.post("/signup", authLimiter, signup);

// POST /api/auth/login
router.post("/login", authLimiter, login);

// POST /api/auth/google
router.post("/google", authLimiter, googleAuth);

// POST /api/auth/logout
router.post("/logout", logout);

// ─── Protected routes ─────────────────────────────────────────────────────────
// GET /api/auth/profile
router.get("/profile", verifyToken, getProfile);

module.exports = router;