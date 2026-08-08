const jwt = require("jsonwebtoken");
const User = require("../models/User");
const { getAuth } = require("../config/firebaseAdmin");

// ─── Helper: generate JWT ─────────────────────────────────────────────────────
const signToken = (payload) => {
  return jwt.sign(payload, process.env.JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRES_IN || "12h",
  });
};

// ─── Helper: calculate expiry epoch (ms) ─────────────────────────────────────
const tokenExpiryMs = () => {
  const decoded = jwt.decode(signToken({ temp: true }));
  return decoded.exp * 1000;
};

// ─── POST /api/auth/signup ────────────────────────────────────────────────────
const signup = async (req, res) => {
  try {
    const { uid, name, email } = req.body;

    // Validate required fields
    if (!uid || !name || !email) {
      return res.status(400).json({
        success: false,
        message: "uid, name, and email are required.",
      });
    }

    // Check duplicates
    const existingUser = await User.findOne({ $or: [{ uid }, { email: email.toLowerCase() }] });
    if (existingUser) {
      const field = existingUser.uid === uid ? "UID" : "email";
      return res.status(409).json({
        success: false,
        message: `A user with this ${field} already exists.`,
      });
    }

    // Create user document
    const user = await User.create({
      uid,
      name: name.trim(),
      email: email.toLowerCase().trim(),
      role: "user",
      lastLoginAt: new Date(),
    });

    // Issue JWT
    const token = signToken({ uid: user.uid, email: user.email, role: user.role });
    const expiresAt = Date.now() + 12 * 60 * 60 * 1000; // 12 h from now

    return res.status(201).json({
      success: true,
      message: "Account created successfully.",
      token,
      expiresAt,
      user: user.toSafeObject(),
    });
  } catch (error) {
    // Mongoose duplicate key
    if (error.code === 11000) {
      const field = Object.keys(error.keyPattern)[0];
      return res.status(409).json({
        success: false,
        message: `An account with this ${field} already exists.`,
      });
    }
    console.error("signup error:", error);
    return res.status(500).json({ success: false, message: "Internal server error during signup." });
  }
};

// ─── POST /api/auth/login ─────────────────────────────────────────────────────
const login = async (req, res) => {
  try {
    const { uid } = req.body;

    if (!uid) {
      return res.status(400).json({ success: false, message: "uid is required." });
    }

    // Fetch user from DB
    const user = await User.findOne({ uid });
    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found. Please sign up first.",
      });
    }

    if (!user.isActive) {
      return res.status(403).json({ success: false, message: "Account deactivated." });
    }

    // Update last login timestamp
    user.lastLoginAt = new Date();
    await user.save();

    // Issue JWT
    const token = signToken({ uid: user.uid, email: user.email, role: user.role });
    const expiresAt = Date.now() + 12 * 60 * 60 * 1000;

    return res.status(200).json({
      success: true,
      message: "Login successful.",
      token,
      expiresAt,
      user: user.toSafeObject(),
    });
  } catch (error) {
    console.error("login error:", error);
    return res.status(500).json({ success: false, message: "Internal server error during login." });
  }
};

// ─── GET /api/auth/profile  (protected) ──────────────────────────────────────
const getProfile = async (req, res) => {
  try {
    const user = await User.findOne({ uid: req.user.uid });
    if (!user) {
      return res.status(404).json({ success: false, message: "User not found." });
    }

    return res.status(200).json({
      success: true,
      user: user.toSafeObject(),
    });
  } catch (error) {
    console.error("getProfile error:", error);
    return res.status(500).json({ success: false, message: "Internal server error." });
  }
};

// ─── POST /api/auth/google ────────────────────────────────────────────────────
// Verifies a Firebase ID token (Google sign-in), upserts the user, issues JWT.
const googleAuth = async (req, res) => {
  try {
    const { idToken } = req.body;
    if (!idToken) {
      return res.status(400).json({ success: false, message: "idToken is required." });
    }

    // Verify Firebase ID token
    const decoded = await getAuth().verifyIdToken(idToken);
    const { uid, email, name: displayName } = decoded;

    // Upsert user
    let user = await User.findOne({ uid });
    if (!user) {
      user = await User.create({
        uid,
        name: displayName || email.split("@")[0],
        email: email.toLowerCase(),
        role: "user",
        lastLoginAt: new Date(),
      });
    } else {
      user.lastLoginAt = new Date();
      await user.save();
    }

    const token = signToken({ uid: user.uid, email: user.email, role: user.role });
    const expiresAt = Date.now() + 12 * 60 * 60 * 1000;

    return res.status(200).json({
      success: true,
      message: "Google authentication successful.",
      token,
      expiresAt,
      user: user.toSafeObject(),
    });
  } catch (error) {
    if (error.code?.startsWith("auth/")) {
      return res.status(401).json({ success: false, message: "Invalid or expired Firebase ID token." });
    }
    console.error("googleAuth error:", error);
    return res.status(500).json({ success: false, message: "Internal server error during Google auth." });
  }
};

// ─── POST /api/auth/logout ────────────────────────────────────────────────────
// Stateless JWT — client clears storage; this endpoint is a no-op acknowledgement.
const logout = async (req, res) => {
  return res.status(200).json({ success: true, message: "Logged out successfully." });
};

module.exports = { signup, login, getProfile, googleAuth, logout };