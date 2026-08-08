/**
 * ModelReliabilityCard.jsx
 * ===========================
 * Compact model-reliability display for History.jsx / AnalysisDetails.jsx
 * — denser than the full ModelReliabilityPanel used on the main Dashboard,
 * but pulls from the exact same backend-provided metrics (never hardcoded).
 *
 * Accepts EITHER:
 *   - a full `reliability` object (same shape as result.model_reliability
 *     from predict.py), or
 *   - the flattened History-entry fields (meanIoU, meanF1, valAUC) stored
 *     by historyController.js, via the `flat` prop.
 */

import { motion } from "framer-motion";
import { ShieldCheck } from "lucide-react";

function Chip({ label, value, color }) {
  const available = value !== null && value !== undefined;
  return (
    <div
      className="flex flex-col gap-0.5 px-3 py-2 rounded-xl flex-1 min-w-[100px]"
      style={{ background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.07)" }}
    >
      <span className="text-[10px] text-[#777] uppercase tracking-wide" style={{ fontFamily: "Inter, sans-serif" }}>
        {label}
      </span>
      <span
        className="text-sm font-bold"
        style={{ fontFamily: "Poppins, sans-serif", color: available ? color : "#555" }}
      >
        {available ? `${value}%` : "N/A"}
      </span>
    </div>
  );
}

export default function ModelReliabilityCard({ reliability, flat }) {
  // Normalize either input shape into one flat set of values.
  const siameseAcc = reliability?.siamese_val_accuracy ?? null;
  const unetIoU = reliability?.unet_mean_iou ?? flat?.meanIoU ?? null;
  const unetF1 = reliability?.unet_mean_f1 ?? flat?.meanF1 ?? null;
  const unetAUC = reliability?.unet_val_auc ?? flat?.valAUC ?? null;

  return (
    <motion.div
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4 }}
      className="rounded-2xl p-5"
      style={{
        background: "rgba(255,255,255,0.025)",
        border: "1px solid rgba(255,255,255,0.08)",
      }}
    >
      <div className="flex items-center gap-2 mb-3">
        <ShieldCheck size={14} className="text-green-400" />
        <p className="text-xs font-semibold tracking-wide text-[#A1A1AA]" style={{ fontFamily: "Inter, sans-serif" }}>
          Model Reliability
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        <Chip label="Siamese Accuracy" value={siameseAcc} color="#EF4444" />
        <Chip label="U-Net IoU" value={unetIoU} color="#22c55e" />
        <Chip label="U-Net F1" value={unetF1} color="#4ade80" />
        <Chip label="U-Net AUC" value={unetAUC} color="#60a5fa" />
      </div>
    </motion.div>
  );
}