const express    = require("express");
const cors       = require("cors");
const helmet     = require("helmet");
const morgan     = require("morgan");
const rateLimit  = require("express-rate-limit");

const authRoutes    = require("./routes/authRoutes");
const mlRoutes      = require("./routes/mlRoutes");
const historyRoutes = require("./routes/historyRoutes");
const exportRoutes  = require("./routes/exportRoutes");

const app = express();

// ── Security headers ──────────────────────────────────────────────────────────
app.use(helmet());

// ── CORS ──────────────────────────────────────────────────────────────────────
const allowedOrigins = [
  process.env.CLIENT_ORIGIN || "http://localhost:5173",
  "http://localhost:3000",
];

app.use(
  cors({
    origin: (origin, cb) => {
      if (!origin || allowedOrigins.includes(origin)) return cb(null, true);
      return cb(new Error(`CORS policy: origin ${origin} not allowed`));
    },
    credentials:    true,
    methods:        ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"],
  })
);

// ── Body parsers ──────────────────────────────────────────────────────────────
// Raised from 10kb: /api/history/save stores the full predict.py result,
// including base64-encoded PNG maps, which routinely exceeds 10kb.
app.use(express.json({ limit: "15mb" }));
app.use(express.urlencoded({ extended: true, limit: "15mb" }));

// ── Logger ────────────────────────────────────────────────────────────────────
if (process.env.NODE_ENV !== "test") {
  app.use(morgan(process.env.NODE_ENV === "production" ? "combined" : "dev"));
}

// ── Global rate limit ─────────────────────────────────────────────────────────
app.use(
  rateLimit({
    windowMs: 60 * 1000,
    max:      200,
    standardHeaders: true,
    legacyHeaders:   false,
  })
);

// ── Health check ──────────────────────────────────────────────────────────────
app.get("/health", (_req, res) =>
  res.json({ status: "ok", timestamp: new Date().toISOString() })
);

// ── Routes ────────────────────────────────────────────────────────────────────
app.use("/api/auth",    authRoutes);
app.use("/api/ml",      mlRoutes);
app.use("/api/history", historyRoutes);
app.use("/api/export",  exportRoutes);

// Protected dashboard / projects / results stubs
const { verifyToken } = require("./middleware/authMiddleware");

app.get("/api/dashboard", verifyToken, (_req, res) =>
  res.json({ success: true, message: "Welcome to your dashboard.", user: _req.user })
);
app.get("/api/projects", verifyToken, (_req, res) =>
  res.json({ success: true, projects: [], message: "Projects endpoint (coming soon)." })
);
app.get("/api/results", verifyToken, (_req, res) =>
  res.json({ success: true, results: [], message: "Results endpoint (coming soon)." })
);

// ── 404 ───────────────────────────────────────────────────────────────────────
app.use((_req, res) =>
  res.status(404).json({ success: false, message: "Route not found." })
);

// ── Global error handler ──────────────────────────────────────────────────────
app.use((err, _req, res, _next) => {
  console.error("Unhandled error:", err);
  res.status(err.status || 500).json({
    success: false,
    message: err.message || "Internal server error.",
  });
});

module.exports = app;