const mongoose = require("mongoose");

/**
 * TemporalAnalysisResult
 * =========================
 * Requirement 2/4 — exact year-pair result cache. One document per
 * unique (projectId, startYear, endYear, modelVersion, pipelineVersion)
 * combination. This is what lets the backend answer "has 2018->2023
 * already been analyzed with the CURRENT models?" without ever asking
 * the ML pipeline to re-run.
 *
 * This is a SEPARATE collection from models/AnalysisHistory.js on
 * purpose:
 *   - AnalysisHistory  = per-user "my saved runs" list (History.jsx /
 *     AnalysisDetails.jsx). One row per save; the same year pair can
 *     appear multiple times (once per user, or if a user re-saves).
 *   - TemporalAnalysisResult = the single source of truth for "has this
 *     EXACT inference already been computed", independent of who asked
 *     or how many times. mlController.js consults this BEFORE ever
 *     calling the Python microservice.
 *
 * Neither collection replaces the other — both keep working exactly as
 * before; this one is new and purely additive.
 */
const temporalAnalysisResultSchema = new mongoose.Schema(
  {
    projectId: {
      type: String,
      required: true,
      trim: true,
      default: "default",
      index: true,
    },
    startYear: { type: Number, required: true, min: 2017, max: 2025 },
    endYear: { type: Number, required: true, min: 2017, max: 2025 },

    modelVersion: { type: String, required: true, trim: true },
    pipelineVersion: { type: String, required: true, trim: true },

    // Deterministic cache key:
    //   `${projectId}_${startYear}_${endYear}_${modelVersion}_${pipelineVersion}`
    // Built by services/analysisCache.js — never set by hand elsewhere.
    analysisKey: {
      type: String,
      required: true,
      unique: true,
    },

    status: {
      type: String,
      enum: ["pending", "running", "completed", "failed"],
      default: "pending",
      index: true,
    },

    // Populated once Python's /predict "complete" event arrives with
    // success:true (see sockets/mlSocketRelay.js). Same JSON shape
    // predict.py has always returned — nothing about the result format
    // changes.
    result: { type: mongoose.Schema.Types.Mixed, default: null },

    // Requirement 5/14 — references to any exported/generated files kept
    // outside MongoDB (GeoTIFF/Shapefile). Those are currently generated
    // on-demand by exportController.js rather than persisted, so this
    // stays null for now; kept in the schema so persisting them later
    // doesn't need another migration.
    files: { type: mongoose.Schema.Types.Mixed, default: null },

    // Requirement 8 — the Python job_id currently (or most recently)
    // computing this analysis. Lets a second concurrent request for the
    // same exact year pair attach to the existing job instead of
    // starting a duplicate one, and lets mlSocketRelay.js find the right
    // document when Python's "complete" event comes back.
    jobId: { type: String, default: null, index: true },

    errorMessage: { type: String, default: null },

    // Informational only (not used for access control) — last Firebase
    // UID that requested this exact analysis.
    requestedBy: { type: String, default: null },
  },
  { timestamps: true, versionKey: false }
);

// Requirement 2 — the hard uniqueness guarantee: two completed (or
// concurrently-running) analyses can never exist for the same exact
// key, no matter how many processes race to insert one at the same
// time. services/analysisCache.js relies on this index, not just its
// own JS-level checks, for race-safety (Requirement 8).
temporalAnalysisResultSchema.index({
  projectId: 1,
  startYear: 1,
  endYear: 1,
  modelVersion: 1,
  pipelineVersion: 1,
});

module.exports = mongoose.model("TemporalAnalysisResult", temporalAnalysisResultSchema);