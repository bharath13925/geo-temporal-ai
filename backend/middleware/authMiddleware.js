const jwt = require("jsonwebtoken");
const User = require("../models/User");

/**
 * verifyToken — reads `Authorization: Bearer <token>`, validates it,
 * attaches decoded payload to req.user.
 */
const verifyToken = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      return res.status(401).json({
        success: false,
        message: "Access denied. No token provided.",
      });
    }

    const token = authHeader.split(" ")[1];

    if (!token) {
      return res.status(401).json({
        success: false,
        message: "Access denied. Invalid token format.",
      });
    }

    // Verify & decode
    const decoded = jwt.verify(token, process.env.JWT_SECRET);

    // Optionally confirm user still exists in DB
    const user = await User.findOne({ uid: decoded.uid }).lean();
    if (!user) {
      return res.status(401).json({
        success: false,
        message: "User account not found. Please sign up again.",
      });
    }

    if (!user.isActive) {
      return res.status(403).json({
        success: false,
        message: "Account deactivated. Contact support.",
      });
    }

    req.user = decoded; // { uid, email, role }
    next();
  } catch (error) {
    if (error.name === "TokenExpiredError") {
      return res.status(401).json({
        success: false,
        message: "Token expired. Please log in again.",
        code: "TOKEN_EXPIRED",
      });
    }
    if (error.name === "JsonWebTokenError") {
      return res.status(401).json({
        success: false,
        message: "Invalid token.",
        code: "INVALID_TOKEN",
      });
    }
    console.error("verifyToken error:", error);
    return res.status(500).json({ success: false, message: "Server error during authentication." });
  }
};

/**
 * requireRole — restrict route to specific roles (e.g. 'admin')
 * Must be used AFTER verifyToken.
 */
const requireRole = (...roles) => {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        message: "Forbidden. Insufficient permissions.",
      });
    }
    next();
  };
};

module.exports = { verifyToken, requireRole };