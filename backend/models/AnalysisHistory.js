const mongoose = require("mongoose");

/**
 * AnalysisHistory
 * =================
 * One document per successful change-detection prediction. Saved
 * automatically by the frontend immediately after a successful
 * POST /api/ml/analyze response (see Dashboard.jsx -> historyController.js
 * via POST /api/history/save).
 *
 * `userId` stores the Firebase UID (same value as req.user.uid attached by
 * authMiddleware.verifyToken), matching the pattern already used by the
 * User model's `uid` field — NOT a Mongo ObjectId reference, since auth in
 * this project is keyed on Firebase UID throughout.
 */
const analysisHistorySchema = new mongoose.Schema(
  {
    userId: {
      type: String,
      required: [true, "userId is required"],
      trim: true,
      index: true,
    },
    startYear: {
      type: Number,
      required: [true, "startYear is required"],
      min: 2017,
      max: 2025,
    },
    endYear: {
      type: Number,
      required: [true, "endYear is required"],
      min: 2017,
      max: 2025,
    },

    changedAreaHa: {
      type: Number,
      default: 0,
    },
    confidence: {
      type: Number, // Spatial Confidence Score, post spectral verification
      default: 0,
    },

    dominantTransition: {
      type: String,
      default: "",
    },

    urbanExpansionArea: {
      type: Number, // hectares, all transitions -> Built Area
      default: 0,
    },

    latitude: {
      type: Number,
      default: null,
    },
    longitude: {
      type: Number,
      default: null,
    },

    // Model reliability snapshot at the time of this analysis — kept so
    // history entries remain meaningful even if the model is retrained
    // later with different validation metrics.
    meanIoU: {
      type: Number,
      default: null,
    },
    meanF1: {
      type: Number,
      default: null,
    },
    valAUC: {
      type: Number,
      default: null,
    },

    // Full raw result snapshot, optional — lets AnalysisDetails.jsx render
    // the complete picture (maps, transitions, hotspots) without re-running
    // inference. Stored as Mixed/Object since predict.py's response shape
    // can evolve independently of this schema.
    rawResult: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
    },
  },
  {
    timestamps: true, // adds createdAt & updatedAt automatically
    versionKey: false,
  }
);

// Fast "newest first per user" pagination/search
analysisHistorySchema.index({ userId: 1, createdAt: -1 });
analysisHistorySchema.index({ userId: 1, startYear: 1, endYear: 1 });

// Trim the heavy rawResult payload out of list views; full detail views
// can request it explicitly via getAnalysisById.
analysisHistorySchema.methods.toListItem = function () {
  return {
    id: this._id,
    startYear: this.startYear,
    endYear: this.endYear,
    changedAreaHa: this.changedAreaHa,
    confidence: this.confidence,
    dominantTransition: this.dominantTransition,
    urbanExpansionArea: this.urbanExpansionArea,
    latitude: this.latitude,
    longitude: this.longitude,
    meanIoU: this.meanIoU,
    meanF1: this.meanF1,
    valAUC: this.valAUC,
    createdAt: this.createdAt,
  };
};

const AnalysisHistory = mongoose.model("AnalysisHistory", analysisHistorySchema);
module.exports = AnalysisHistory;