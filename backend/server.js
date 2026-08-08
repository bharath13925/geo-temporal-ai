require("dotenv").config();

const app = require("./app");
const connectDB = require("./config/db");
const { initFirebaseAdmin } = require("./config/firebaseAdmin");

const PORT = process.env.PORT || 5000;

const startServer = async () => {
  try {
    // 1. Connect MongoDB
    await connectDB();

    // 2. Initialize Firebase Admin
    initFirebaseAdmin();

    // 3. Start HTTP server
    app.listen(PORT, () => {
      console.log(`\n🚀 GeoTemporal AI server running on port ${PORT}`);
      console.log(`   Environment : ${process.env.NODE_ENV || "development"}`);
      console.log(`   Health check: http://localhost:${PORT}/health`);
      console.log(`   Auth API    : http://localhost:${PORT}/api/auth\n`);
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