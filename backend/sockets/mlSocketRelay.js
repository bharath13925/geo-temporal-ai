/**
 * sockets/mlSocketRelay.js
 * ===========================
 * Prompt 2 — Live progress over WebSockets.
 *
 * Architecture (kept consistent with your existing layering — React never
 * talks to the Python microservice directly):
 *
 *   React  <--socket.io-->  Node (this file)  <--socket.io-client-->  Flask
 *
 * Node opens ONE persistent socket.io-client connection to the Python
 * microservice and relays "progress" / "complete" events into the
 * matching room on Node's own Socket.IO server, which the browser is
 * connected to. Rooms are keyed by job_id so multiple users' concurrent
 * analyses never cross-talk.
 *
 * Does not change any REST route — /api/ml/* still exists exactly as
 * before; this only adds the realtime side-channel for progress.
 */

const { io: ioClient } = require("socket.io-client");

const PYTHON_BASE = process.env.PYTHON_API_URL || "http://localhost:5001";

function initMlSocketRelay(io) {
  // ── Node -> Python: one shared client connection ──────────────────────────
  const pySocket = ioClient(PYTHON_BASE, {
    transports: ["websocket", "polling"],
    reconnection: true,
    reconnectionDelay: 1000,
  });

  pySocket.on("connect", () => {
    console.log(`🔌 Connected to Python Socket.IO at ${PYTHON_BASE}`);
  });
  pySocket.on("disconnect", () => {
    console.warn("⚠️  Disconnected from Python Socket.IO — will auto-reconnect.");
  });
  pySocket.on("connect_error", (err) => {
    console.error("❌ Python Socket.IO connection error:", err.message);
  });

  // Relay progress -> the Node room for that job_id
  pySocket.on("progress", (data) => {
    if (!data?.job_id) return;
    io.to(data.job_id).emit("progress", data);
  });

  // Relay completion -> the Node room for that job_id
  pySocket.on("complete", (data) => {
    if (!data?.job_id) return;
    io.to(data.job_id).emit("complete", data);
  });

  // ── React -> Node: browser joins the room for its job_id ──────────────────
  io.on("connection", (socket) => {
    socket.on("join", (jobId) => {
      if (!jobId || typeof jobId !== "string") return;
      socket.join(jobId);
      // Make sure Python is also tracking this room so events for a job
      // started just before this "join" arrives aren't dropped.
      pySocket.emit("join", { job_id: jobId });
    });

    socket.on("disconnect", () => {
      // socket.io automatically leaves all rooms on disconnect — nothing
      // else to clean up here.
    });
  });

  return { pySocket };
}

module.exports = { initMlSocketRelay };