const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const morgan = require("morgan");
const rateLimit = require("express-rate-limit");

const authRoutes = require("./routes/authRoutes");
const mlRoutes = require("./routes/mlRoutes");
const historyRoutes = require("./routes/historyRoutes");
const exportRoutes = require("./routes/exportRoutes");

const app = express();

// ─────────────────────────────────────────────────────────────────────────────
// SECURITY HEADERS
// ─────────────────────────────────────────────────────────────────────────────

app.use(helmet());

// ─────────────────────────────────────────────────────────────────────────────
// CORS
// ─────────────────────────────────────────────────────────────────────────────

const allowedOrigins = [
  "https://geo-temporal-ai.vercel.app",
  "http://localhost:5173",
  "http://localhost:3000",
];

// Add CLIENT_ORIGIN from environment if available
if (
  process.env.CLIENT_ORIGIN &&
  !allowedOrigins.includes(process.env.CLIENT_ORIGIN)
) {
  allowedOrigins.push(process.env.CLIENT_ORIGIN);
}

console.log("Allowed CORS origins:", allowedOrigins);

const corsOptions = {
  origin: (origin, callback) => {
    // Requests without Origin:
    // Postman, curl, server-to-server requests, etc.
    if (!origin) {
      return callback(null, true);
    }

    if (allowedOrigins.includes(origin)) {
      return callback(null, true);
    }

    console.error("❌ CORS blocked origin:", origin);

    return callback(
      new Error(`CORS policy: origin ${origin} not allowed`)
    );
  },

  credentials: true,

  methods: [
    "GET",
    "POST",
    "PUT",
    "PATCH",
    "DELETE",
    "OPTIONS",
  ],

  allowedHeaders: [
    "Content-Type",
    "Authorization",
  ],

  optionsSuccessStatus: 204,
};

// Apply CORS middleware
app.use(cors(corsOptions));

// Handle browser preflight requests
app.options("*", cors(corsOptions));

// ─────────────────────────────────────────────────────────────────────────────
// BODY PARSERS
// ─────────────────────────────────────────────────────────────────────────────

app.use(
  express.json({
    limit: "15mb",
  })
);

app.use(
  express.urlencoded({
    extended: true,
    limit: "15mb",
  })
);

// ─────────────────────────────────────────────────────────────────────────────
// LOGGER
// ─────────────────────────────────────────────────────────────────────────────

if (process.env.NODE_ENV !== "test") {
  app.use(
    morgan(
      process.env.NODE_ENV === "production"
        ? "combined"
        : "dev"
    )
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// RATE LIMIT
// ─────────────────────────────────────────────────────────────────────────────

app.use(
  rateLimit({
    windowMs: 60 * 1000,
    max: 200,

    standardHeaders: true,
    legacyHeaders: false,

    message: {
      success: false,
      message: "Too many requests. Please try again later.",
    },
  })
);

// ─────────────────────────────────────────────────────────────────────────────
// HEALTH CHECK
// ─────────────────────────────────────────────────────────────────────────────

app.get("/health", (_req, res) => {
  res.status(200).json({
    status: "ok",
    timestamp: new Date().toISOString(),
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// API ROUTES
// ─────────────────────────────────────────────────────────────────────────────

app.use("/api/auth", authRoutes);

app.use("/api/ml", mlRoutes);

app.use("/api/history", historyRoutes);

app.use("/api/export", exportRoutes);

// ─────────────────────────────────────────────────────────────────────────────
// PROTECTED DASHBOARD / PROJECTS / RESULTS
// ─────────────────────────────────────────────────────────────────────────────

const { verifyToken } = require("./middleware/authMiddleware");

app.get(
  "/api/dashboard",
  verifyToken,
  (_req, res) => {
    res.json({
      success: true,
      message: "Welcome to your dashboard.",
      user: _req.user,
    });
  }
);

app.get(
  "/api/projects",
  verifyToken,
  (_req, res) => {
    res.json({
      success: true,
      projects: [],
      message: "Projects endpoint (coming soon).",
    });
  }
);

app.get(
  "/api/results",
  verifyToken,
  (_req, res) => {
    res.json({
      success: true,
      results: [],
      message: "Results endpoint (coming soon).",
    });
  }
);

// ─────────────────────────────────────────────────────────────────────────────
// 404 HANDLER
// ─────────────────────────────────────────────────────────────────────────────

app.use((_req, res) => {
  res.status(404).json({
    success: false,
    message: "Route not found.",
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// GLOBAL ERROR HANDLER
// ─────────────────────────────────────────────────────────────────────────────

app.use((err, _req, res, _next) => {
  console.error("❌ Unhandled error:", err);

  res.status(err.status || 500).json({
    success: false,
    message: err.message || "Internal server error.",
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// EXPORT
// ─────────────────────────────────────────────────────────────────────────────

module.exports = app;