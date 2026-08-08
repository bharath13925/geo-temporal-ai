/**
 * StageProgressTracker.jsx  (v2)
 * ==================================
 * Prompt 1 — Professional multi-stage progress tracker.
 *
 * v2 change: reordered "Fuzzy Confidence" and "NDVI/NDBI Verification" to
 * match predict.py's ACTUAL execution order (fuzzy confidence is computed
 * first, then spectrally verified/adjusted — see predict_year_pair). Now
 * that Prompt 2 drives this from real backend stage_index events, the
 * label order has to match reality or stages would appear to complete
 * out of sequence.
 *
 * Visual rules (per spec):
 *   - Completed stages  -> green, check mark
 *   - Active stage      -> animates, spinner
 *   - Future stages     -> gray
 */

import { motion, AnimatePresence } from "framer-motion";
import { Check, Loader2, Circle } from "lucide-react";

// Keep in sync with predict_api.py's STAGE_LABELS and predict.py's _emit()
// call order.
export const PIPELINE_STAGES = [
  "Loading Sentinel Images",
  "Loading Dynamic World Labels",
  "Running Siamese CNN",
  "Running U-Net",
  "Transition Detection",
  "Spatial Refinement (3×3)",
  "Fuzzy Confidence",
  "NDVI/NDBI Verification",
  "Explainable AI",
  "Generating Maps",
  "Preparing Report",
  "Sending Results",
];

function StageRow({ label, status, index }) {
  const isDone = status === "done";
  const isActive = status === "active";

  return (
    <motion.div
      initial={{ opacity: 0, x: -10 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ duration: 0.3, delay: index * 0.02 }}
      className="flex items-center gap-3 py-2 px-1 relative"
    >
      {index < PIPELINE_STAGES.length - 1 && (
        <div
          className="absolute left-[13px] top-[26px] w-px h-[calc(100%-6px)]"
          style={{
            background: isDone
              ? "linear-gradient(180deg, #22c55e, rgba(34,197,94,0.2))"
              : "rgba(255,255,255,0.08)",
          }}
          aria-hidden="true"
        />
      )}

      <div
        className="relative w-[26px] h-[26px] rounded-full flex items-center justify-center shrink-0 z-10"
        style={{
          background: isDone
            ? "rgba(34,197,94,0.15)"
            : isActive
            ? "rgba(239,68,68,0.15)"
            : "rgba(255,255,255,0.04)",
          border: isDone
            ? "1px solid rgba(34,197,94,0.4)"
            : isActive
            ? "1px solid rgba(239,68,68,0.4)"
            : "1px solid rgba(255,255,255,0.08)",
        }}
      >
        <AnimatePresence mode="wait" initial={false}>
          {isDone && (
            <motion.div key="check" initial={{ scale: 0, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0, opacity: 0 }} transition={{ type: "spring", stiffness: 500, damping: 20 }}>
              <Check size={13} className="text-green-400" strokeWidth={3} />
            </motion.div>
          )}
          {isActive && (
            <motion.div key="spinner" initial={{ scale: 0, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0, opacity: 0 }}>
              <Loader2 size={13} className="text-red-400 animate-spin" />
            </motion.div>
          )}
          {!isDone && !isActive && (
            <motion.div key="circle" initial={{ scale: 0, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0, opacity: 0 }}>
              <Circle size={8} className="text-[#444]" fill="#444" />
            </motion.div>
          )}
        </AnimatePresence>

        {isActive && (
          <motion.div
            className="absolute inset-0 rounded-full"
            style={{ border: "1px solid rgba(239,68,68,0.5)" }}
            animate={{ scale: [1, 1.5], opacity: [0.6, 0] }}
            transition={{ duration: 1.4, repeat: Infinity, ease: "easeOut" }}
          />
        )}
      </div>

      <span
        className="text-sm transition-colors duration-300"
        style={{ fontFamily: "Inter, sans-serif", color: isDone ? "#4ade80" : isActive ? "#fff" : "#666", fontWeight: isActive ? 600 : 500 }}
      >
        {label}
      </span>

      {isActive && (
        <motion.span
          className="ml-auto text-[10px] font-semibold tracking-wider uppercase shrink-0"
          style={{ color: "#f87171", fontFamily: "Inter, sans-serif" }}
          animate={{ opacity: [0.5, 1, 0.5] }}
          transition={{ duration: 1.6, repeat: Infinity }}
        >
          In progress
        </motion.span>
      )}
      {isDone && (
        <span className="ml-auto text-[10px] font-semibold tracking-wider uppercase shrink-0" style={{ color: "#4ade80", fontFamily: "Inter, sans-serif" }}>
          Done
        </span>
      )}
    </motion.div>
  );
}

/**
 * @param {number} currentStageIndex - 0-based index of the currently
 *   active stage. Pass PIPELINE_STAGES.length once fully complete.
 */
export default function StageProgressTracker({ currentStageIndex = 0 }) {
  const completedCount = Math.min(currentStageIndex, PIPELINE_STAGES.length);
  const overallPct = Math.round((completedCount / PIPELINE_STAGES.length) * 100);

  return (
    <div className="rounded-2xl p-5" style={{ background: "rgba(0,0,0,0.2)", border: "1px solid rgba(255,255,255,0.06)" }}>
      <div className="flex items-center justify-between mb-4">
        <p className="text-xs font-semibold tracking-widest uppercase text-[#A1A1AA]" style={{ fontFamily: "Inter, sans-serif" }}>
          Pipeline Progress
        </p>
        <span className="text-xs font-bold text-white" style={{ fontFamily: "Poppins, sans-serif" }}>
          {overallPct}%
        </span>
      </div>

      <div className="h-1.5 rounded-full overflow-hidden mb-5" style={{ background: "rgba(255,255,255,0.07)" }}>
        <motion.div
          className="h-full rounded-full"
          style={{ background: "linear-gradient(90deg, #22c55e, #EF4444, #F97316)" }}
          animate={{ width: `${overallPct}%` }}
          transition={{ duration: 0.6, ease: "easeOut" }}
        />
      </div>

      <div className="flex flex-col">
        {PIPELINE_STAGES.map((label, i) => {
          const status = i < currentStageIndex ? "done" : i === currentStageIndex ? "active" : "pending";
          return <StageRow key={label} label={label} status={status} index={i} />;
        })}
      </div>
    </div>
  );
}