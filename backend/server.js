require("dotenv").config();

const http = require("http");
const { Server } = require("socket.io");

const app = require("./app");
const connectDB = require("./config/db");
const { initFirebaseAdmin } = require("./config/firebaseAdmin");
const { initMlSocketRelay } = require("./sockets/mlSocketRelay");

const PORT = process.env.PORT || 5000;

// ─────────────────────────────────────────────────────────────────────────────
// HTTP SERVER
// ─────────────────────────────────────────────────────────────────────────────

const server = http.createServer(app);

// ─────────────────────────────────────────────────────────────────────────────
// CORS ORIGINS
// ─────────────────────────────────────────────────────────────────────────────

const allowedOrigins = [
  "https://geo-temporal-ai.vercel.app",
  "http://localhost:5173",
  "http://localhost:3000",
];

// Add CLIENT_ORIGIN from Render environment variables if provided
if (
  process.env.CLIENT_ORIGIN &&
  !allowedOrigins.includes(process.env.CLIENT_ORIGIN)
) {
  allowedOrigins.push(process.env.CLIENT_ORIGIN);
}

console.log("Allowed origins:", allowedOrigins);

// ─────────────────────────────────────────────────────────────────────────────
// SOCKET.IO
// ─────────────────────────────────────────────────────────────────────────────

const io = new Server(server, {
  cors: {
    origin: allowedOrigins,
    credentials: true,
    methods: ["GET", "POST"],
  },
});

// Make Socket.IO available to controllers through:
// req.app.get("io")
app.set("io", io);

// ─────────────────────────────────────────────────────────────────────────────
// START SERVER
// ─────────────────────────────────────────────────────────────────────────────

const startServer = async () => {
  try {
    // 1. Connect MongoDB
    await connectDB();

    // 2. Initialize Firebase Admin
    initFirebaseAdmin();

    // 3. Initialize Python ML socket relay
    initMlSocketRelay(io);

    // 4. Start HTTP + WebSocket server
    server.listen(PORT, () => {
      console.log("\n========================================");
      console.log("🚀 GeoTemporal AI Server Started");
      console.log("========================================");
      console.log(`Port        : ${PORT}`);
      console.log(
        `Environment : ${process.env.NODE_ENV || "development"}`
      );
      console.log(`Client      : ${process.env.CLIENT_ORIGIN || "not set"}`);
      console.log(
        `Health      : http://localhost:${PORT}/health`
      );
      console.log(
        `Auth API    : http://localhost:${PORT}/api/auth`
      );
      console.log(
        `Socket.IO   : ws://localhost:${PORT}`
      );
      console.log("========================================\n");
    });
  } catch (error) {
    console.error("❌ Fatal startup error:", error);
    process.exit(1);
  }
};

// ─────────────────────────────────────────────────────────────────────────────
// GRACEFUL SHUTDOWN
// ─────────────────────────────────────────────────────────────────────────────

process.on("SIGTERM", () => {
  console.log("SIGTERM received — shutting down gracefully.");

  server.close(() => {
    console.log("HTTP server closed.");
    process.exit(0);
  });
});

process.on("SIGINT", () => {
  console.log("SIGINT received — shutting down gracefully.");

  server.close(() => {
    console.log("HTTP server closed.");
    process.exit(0);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// RUN
// ─────────────────────────────────────────────────────────────────────────────

startServer();