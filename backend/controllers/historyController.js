/**
 * historyController.js
 * =======================
 * Persists every successful change-detection prediction to MongoDB so
 * users can browse, search, and revisit past analyses without re-running
 * inference.
 *
 * Routes (see routes/historyRoutes.js):
 *   POST   /api/history/save       → saveAnalysis
 *   GET    /api/history            → getUserHistory   (paginated, searchable)
 *   GET    /api/history/:id        → getAnalysisById
 *   DELETE /api/history/:id        → deleteAnalysis
 *
 * All routes are protected by verifyToken (see historyRoutes.js), so
 * req.user.uid is always available and every query is scoped to that user
 * — one user can never read or delete another user's history.
 */

const mongoose = require("mongoose");
const AnalysisHistory = require("../models/AnalysisHistory");

// ─── Helper: pull the handful of summary fields out of a full predict.py
//     result object, the same shape mlController.js forwards as `result`.
const extractSummaryFields = (result = {}) => {
  return {
    changedAreaHa: result.area_ha ?? 0,
    confidence: result.mean_confidence ?? 0,
    dominantTransition: result.dominant_change_type || result.top_transition || "",
    urbanExpansionArea: result.urban_expansion?.area_ha ?? 0,
    latitude: result.center_lat ?? null,
    longitude: result.center_lon ?? null,
    meanIoU: result.model_reliability?.unet_mean_iou ?? null,
    meanF1: result.model_reliability?.unet_mean_f1 ?? null,
    valAUC: result.model_reliability?.unet_val_auc ?? null,
  };
};

// ─── POST /api/history/save ───────────────────────────────────────────────────
const saveAnalysis = async (req, res) => {
  try {
    const { startYear, endYear, result } = req.body;

    if (!startYear || !endYear) {
      return res.status(400).json({
        success: false,
        message: "startYear and endYear are required.",
      });
    }

    const sy = parseInt(startYear, 10);
    const ey = parseInt(endYear, 10);
    if (isNaN(sy) || isNaN(ey)) {
      return res.status(400).json({
        success: false,
        message: "startYear and endYear must be integers.",
      });
    }

    const summary = extractSummaryFields(result || {});

    const entry = await AnalysisHistory.create({
      userId: req.user.uid,
      startYear: sy,
      endYear: ey,
      ...summary,
      rawResult: result || null,
    });

    return res.status(201).json({
      success: true,
      message: "Analysis saved to history.",
      entry: entry.toListItem(),
    });
  } catch (error) {
    console.error("saveAnalysis error:", error);
    return res.status(500).json({
      success: false,
      message: "Internal server error while saving analysis history.",
    });
  }
};

// ─── GET /api/history ─────────────────────────────────────────────────────────
// Supports pagination (?page=1&limit=10) and search by year
// (?year=2020 matches either startYear or endYear).
const getUserHistory = async (req, res) => {
  try {
    const page = Math.max(parseInt(req.query.page, 10) || 1, 1);
    const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 10, 1), 50);
    const skip = (page - 1) * limit;

    const filter = { userId: req.user.uid };

    if (req.query.year) {
      const y = parseInt(req.query.year, 10);
      if (!isNaN(y)) {
        filter.$or = [{ startYear: y }, { endYear: y }];
      }
    }

    const [items, total] = await Promise.all([
      AnalysisHistory.find(filter)
        .sort({ createdAt: -1 }) // newest first
        .skip(skip)
        .limit(limit)
        .lean(),
      AnalysisHistory.countDocuments(filter),
    ]);

    return res.status(200).json({
      success: true,
      history: items.map((doc) => ({
        id: doc._id,
        startYear: doc.startYear,
        endYear: doc.endYear,
        changedAreaHa: doc.changedAreaHa,
        confidence: doc.confidence,
        dominantTransition: doc.dominantTransition,
        urbanExpansionArea: doc.urbanExpansionArea,
        latitude: doc.latitude,
        longitude: doc.longitude,
        meanIoU: doc.meanIoU,
        meanF1: doc.meanF1,
        valAUC: doc.valAUC,
        createdAt: doc.createdAt,
      })),
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.max(Math.ceil(total / limit), 1),
      },
    });
  } catch (error) {
    console.error("getUserHistory error:", error);
    return res.status(500).json({
      success: false,
      message: "Internal server error while fetching analysis history.",
    });
  }
};

// ─── GET /api/history/:id ─────────────────────────────────────────────────────
const getAnalysisById = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ success: false, message: "Invalid history id." });
    }

    const entry = await AnalysisHistory.findOne({ _id: id, userId: req.user.uid });
    if (!entry) {
      return res.status(404).json({
        success: false,
        message: "Analysis not found, or it does not belong to this account.",
      });
    }

    return res.status(200).json({
      success: true,
      entry: {
        id: entry._id,
        startYear: entry.startYear,
        endYear: entry.endYear,
        changedAreaHa: entry.changedAreaHa,
        confidence: entry.confidence,
        dominantTransition: entry.dominantTransition,
        urbanExpansionArea: entry.urbanExpansionArea,
        latitude: entry.latitude,
        longitude: entry.longitude,
        meanIoU: entry.meanIoU,
        meanF1: entry.meanF1,
        valAUC: entry.valAUC,
        createdAt: entry.createdAt,
        result: entry.rawResult, // full predict.py payload, for AnalysisDetails.jsx
      },
    });
  } catch (error) {
    console.error("getAnalysisById error:", error);
    return res.status(500).json({
      success: false,
      message: "Internal server error while fetching analysis.",
    });
  }
};

// ─── DELETE /api/history/:id ──────────────────────────────────────────────────
const deleteAnalysis = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ success: false, message: "Invalid history id." });
    }

    const deleted = await AnalysisHistory.findOneAndDelete({ _id: id, userId: req.user.uid });
    if (!deleted) {
      return res.status(404).json({
        success: false,
        message: "Analysis not found, or it does not belong to this account.",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Analysis deleted.",
    });
  } catch (error) {
    console.error("deleteAnalysis error:", error);
    return res.status(500).json({
      success: false,
      message: "Internal server error while deleting analysis.",
    });
  }
};

module.exports = { saveAnalysis, getUserHistory, getAnalysisById, deleteAnalysis };