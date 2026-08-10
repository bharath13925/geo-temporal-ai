/**
 * services/analysisCache.js
 * =============================
 * Requirement 2/3/4/8/15 — all the logic for deciding "should this
 * request run inference, or reuse/attach to something that already
 * exists" lives here, kept out of mlController.js on purpose
 * (Requirement 14 — "inference [layer] should not contain a huge amount
 * of MongoDB code"; the equivalent rule applies to the Node controller).
 */

const TemporalAnalysisResult = require("../models/TemporalAnalysisResult");

const MODEL_VERSION = process.env.MODEL_VERSION || "v1";
const PIPELINE_VERSION = process.env.PIPELINE_VERSION || "v1";
const DEFAULT_PROJECT_ID = process.env.ANALYSIS_PROJECT_ID || "default";

/**
 * Deterministic cache key — Requirement 4. MUST stay in sync with how
 * python-microservice/config.py's MODEL_VERSION / PIPELINE_VERSION are
 * set; that's why these are read from the SAME-NAMED env vars here
 * rather than hard-coded.
 */
function buildAnalysisKey({
  projectId = DEFAULT_PROJECT_ID,
  startYear,
  endYear,
  modelVersion = MODEL_VERSION,
  pipelineVersion = PIPELINE_VERSION,
}) {
  return `${projectId}_${startYear}_${endYear}_${modelVersion}_${pipelineVersion}`;
}

/**
 * claimAnalysis
 * ================
 * Atomically decides what a request for (startYear, endYear) should do:
 *
 *   - a COMPLETED doc for this exact key already exists
 *       -> { claimed: false, doc } — caller must NOT run inference (Case B).
 *   - a RUNNING (or pending) doc for this exact key already exists
 *       -> { claimed: false, doc } — caller must NOT start a second
 *          inference job (Requirement 8); caller should let the client
 *          attach to / poll the existing job instead.
 *   - no doc exists, OR the existing doc previously FAILED
 *       -> { claimed: true, doc } — caller now OWNS this analysis and
 *          must run inference exactly once (Case A / Case C / retry
 *          after failure — Requirement 15).
 *
 * Race-safety: two simultaneous first-time requests for the same key
 * both try to insert a doc; the unique index on analysisKey guarantees
 * only one insert can succeed. The loser catches the duplicate-key
 * error (11000) and re-reads whatever the winner just wrote, so it
 * never starts a second inference job either. The same optimistic
 * pattern protects the "retry a failed analysis" path.
 */
async function claimAnalysis({ projectId, startYear, endYear, requestedBy }) {
  const analysisKey = buildAnalysisKey({ projectId, startYear, endYear });

  const existing = await TemporalAnalysisResult.findOne({ analysisKey });

  if (existing) {
    if (existing.status === "completed") {
      return { claimed: false, doc: existing };
    }
    if (existing.status === "running" || existing.status === "pending") {
      return { claimed: false, doc: existing };
    }

    // status === "failed" -> Requirement 15: allow retry. Reclaim only
    // if it's STILL "failed" at the moment of update (optimistic
    // concurrency — guards two simultaneous retries against each other
    // the same way the insert-path below guards two simultaneous
    // first-time requests).
    const reclaimed = await TemporalAnalysisResult.findOneAndUpdate(
      { _id: existing._id, status: "failed" },
      { $set: { status: "running", errorMessage: null, jobId: null, requestedBy } },
      { new: true }
    );
    if (reclaimed) {
      return { claimed: true, doc: reclaimed };
    }
    // Someone else reclaimed it a moment before us — treat like "already running".
    const fresh = await TemporalAnalysisResult.findById(existing._id);
    return { claimed: false, doc: fresh };
  }

  // No doc yet — try to create one. The unique index on analysisKey
  // (see models/TemporalAnalysisResult.js) is the real race-safety
  // mechanism here, not this existence check above.
  try {
    const doc = await TemporalAnalysisResult.create({
      projectId: projectId || DEFAULT_PROJECT_ID,
      startYear,
      endYear,
      modelVersion: MODEL_VERSION,
      pipelineVersion: PIPELINE_VERSION,
      analysisKey,
      status: "running",
      requestedBy,
    });
    return { claimed: true, doc };
  } catch (err) {
    if (err.code === 11000) {
      // Lost the race — another request created it first. Use theirs.
      const doc = await TemporalAnalysisResult.findOne({ analysisKey });
      return { claimed: false, doc };
    }
    throw err;
  }
}

/** Attaches the Python job_id once /predict has accepted the job, so a
 *  duplicate request (or mlSocketRelay.js on completion) can find this
 *  record again. */
async function attachJobId(analysisId, jobId) {
  await TemporalAnalysisResult.findByIdAndUpdate(analysisId, { $set: { jobId } });
}

/** Called from sockets/mlSocketRelay.js when Python emits a successful
 *  "complete" event — the single place a job's true final result gets
 *  persisted, regardless of which request originally started it. */
async function markCompletedByJobId(jobId, result) {
  return TemporalAnalysisResult.findOneAndUpdate(
    { jobId },
    { $set: { status: "completed", result, errorMessage: null } },
    { new: true }
  );
}

/** Called from sockets/mlSocketRelay.js when Python emits a failed
 *  "complete" event. Requirement 15 — never leaves a record stuck in
 *  "running" forever. */
async function markFailedByJobId(jobId, errorMessage) {
  return TemporalAnalysisResult.findOneAndUpdate(
    { jobId },
    { $set: { status: "failed", errorMessage: errorMessage || "Inference failed." } },
    { new: true }
  );
}

/** Used by mlController.js if the initial POST /predict call itself
 *  throws/fails, i.e. before a jobId even exists to key off of. */
async function markFailedById(analysisId, errorMessage) {
  return TemporalAnalysisResult.findByIdAndUpdate(
    analysisId,
    { $set: { status: "failed", errorMessage: errorMessage || "Inference failed." } },
    { new: true }
  );
}

async function getById(analysisId) {
  return TemporalAnalysisResult.findById(analysisId);
}

module.exports = {
  buildAnalysisKey,
  claimAnalysis,
  attachJobId,
  markCompletedByJobId,
  markFailedByJobId,
  markFailedById,
  getById,
  MODEL_VERSION,
  PIPELINE_VERSION,
};