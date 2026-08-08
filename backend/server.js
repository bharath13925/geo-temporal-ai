require("dotenv").config();

const http = require("http");
const { Server } = require("socket.io");

const app = require("./app");
const connectDB = require("./config/db");
const { initFirebaseAdmin } = require("./config/firebaseAdmin");
const { initMlSocketRelay } = require("./sockets/mlSocketRelay");

const PORT = process.env.PORT || 5000;

// Prompt 2 — Socket.IO needs a raw http.Server (not the Express app
// directly) so it can hijack the upgrade handshake for WebSocket
// connections while Express keeps handling normal HTTP requests on the
// exact same port.
const server = http.createServer(app);

const allowedOrigins = [
  process.env.CLIENT_ORIGIN || "http://localhost:5173",
  "http://localhost:3000",
];

const io = new Server(server, {
  cors: {
    origin: allowedOrigins,
    credentials: true,
  },
});

// Make `io` reachable from controllers if ever needed (e.g. to emit
// custom events outside the ml relay) without introducing a circular
// require — controllers can do `req.app.get("io")`.
app.set("io", io);

const startServer = async () => {
  try {
    // 1. Connect MongoDB
    await connectDB();

    // 2. Initialize Firebase Admin
    initFirebaseAdmin();

    // 3. Wire up the Python <-> Node <-> React progress relay
    initMlSocketRelay(io);

    // 4. Start HTTP + WebSocket server (same port)
    server.listen(PORT, () => {
      console.log(`\n🚀 GeoTemporal AI server running on port ${PORT}`);
      console.log(`   Environment : ${process.env.NODE_ENV || "development"}`);
      console.log(`   Health check: http://localhost:${PORT}/health`);
      console.log(`   Auth API    : http://localhost:${PORT}/api/auth`);
      console.log(`   Socket.IO   : ws://localhost:${PORT}\n`);
    });
  } catch (error) {
    console.error("Fatal startup error:", error.message);
    process.exit(1);
  }
};

// Graceful shutdown
process.on("SIGTERM", () => {
  console.log("SIGTERM received — shutting down gracefully.");
  process.exit(0);
});
process.on("SIGINT", () => {
  console.log("SIGINT received — shutting down gracefully.");
  process.exit(0);
});

startServer();