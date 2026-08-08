/**
 * ModelReliabilityPanel.jsx  (UI/UX overhaul — "Model Performance" card)
 * ==========================================================================
 * Surfaces honest, explicitly-labelled validation metrics captured during
 * training (train.py) — never invents a number. If a metric wasn't logged
 * by the training run that produced the currently-loaded model, it is
 * shown as "Not available for this model version" rather than guessed.
 *
 * Each metric now animates in as a filling progress bar (staggered),
 * making the numbers easier to scan and more presentation-friendly.
 */

import { useRef } from "react";
import { motion, useInView } from "framer-motion";
import { ShieldCheck, Info, AlertTriangle, Network, Layers } from "lucide-react";

function MetricBar({ label, value, hint, color = "#4ade80", delay = 0, inView }) {
  const available = value !== null && value !== undefined;
  return (
    <div className="py-2.5">
      <div className="flex items-center justify-between mb-1.5">
        <div>
          <p className="text-sm text-[#D4D4D8]" style={{ fontFamily: "Inter, sans-serif" }}>
            {label}
          </p>
          {hint && (
            <p className="text-[11px] text-[#666] mt-0.5" style={{ fontFamily: "Inter, sans-serif" }}>
              {hint}
            </p>
          )}
        </div>
        <span
          className="text-sm font-bold shrink-0 ml-4"
          style={{ fontFamily: "Poppins, sans-serif", color: available ? color : "#666" }}
        >
          {available ? `${value}%` : "N/A"}
        </span>
      </div>
      <div className="h-1.5 rounded-full overflow-hidden" style={{ background: "rgba(255,255,255,0.06)" }}>
        <motion.div
          className="h-full rounded-full"
          style={{ background: `linear-gradient(90deg, ${color}99, ${color})` }}
          initial={{ width: 0 }}
          animate={{ width: inView && available ? `${value}%` : 0 }}
          transition={{ duration: 1, delay, ease: [0.16, 1, 0.3, 1] }}
        />
      </div>
    </div>
  );
}

export default function ModelReliabilityPanel({ reliability }) {
  const ref = useRef(null);
  const inView = useInView(ref, { once: true, margin: "-60px" });

  if (!reliability) return null;

  const metricsAvailable = reliability.metrics_available !== false;

  return (
    <motion.div
      ref={ref}
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5, delay: 0.15 }}
      whileHover={{ y: -2 }}
      className="rounded-3xl p-6 sm:p-8"
      style={{
        background: "rgba(255,255,255,0.025)",
        border: "1px solid rgba(255,255,255,0.08)",
        backdropFilter: "blur(20px)",
        transition: "border-color 0.3s",
      }}
    >
      {/* Header */}
      <div className="flex items-center gap-3 mb-5">
        <motion.div
          className="w-9 h-9 rounded-xl flex items-center justify-center"
          style={{ background: "rgba(74,222,128,0.12)", border: "1px solid rgba(74,222,128,0.2)" }}
          whileHover={{ scale: 1.1, rotate: 8 }}
        >
          <ShieldCheck size={17} className="text-green-400" />
        </motion.div>
        <div>
          <h3 className="text-sm font-semibold text-white" style={{ fontFamily: "Poppins, sans-serif" }}>
            Model Performance
          </h3>
          <p className="text-xs text-[#A1A1AA]" style={{ fontFamily: "Inter, sans-serif" }}>
            Validation metrics measured on held-out data during training
          </p>
        </div>
      </div>

      {!metricsAvailable && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          className="flex items-start gap-2.5 px-3.5 py-3 rounded-xl mb-5"
          style={{ background: "rgba(234,179,8,0.08)", border: "1px solid rgba(234,179,8,0.2)" }}
        >
          <AlertTriangle size={14} className="text-yellow-400 mt-0.5 shrink-0" />
          <p className="text-xs text-[#D4D4D8]" style={{ fontFamily: "Inter, sans-serif" }}>
            Detailed validation metrics were not captured for this model version.
            Re-run training with the updated train.py to populate this panel.
          </p>
        </motion.div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-8">
        {/* Siamese column */}
        <div>
          <p
            className="text-xs font-semibold tracking-widest uppercase text-[#A1A1AA] mb-1 mt-1 flex items-center gap-1.5"
            style={{ fontFamily: "Inter, sans-serif" }}
          >
            <Network size={11} className="text-red-400" /> Siamese CNN
          </p>
          <MetricBar
            label="Classification Accuracy"
            value={reliability.siamese_val_accuracy}
            hint="Mean of before/after heads"
            color="#EF4444"
            delay={0.05}
            inView={inView}
          />
          <MetricBar
            label="Change Accuracy"
            value={reliability.siamese_val_change_accuracy}
            color="#F97316"
            delay={0.15}
            inView={inView}
          />
          <MetricBar
            label="Before-Year Accuracy"
            value={reliability.siamese_val_before_accuracy}
            color="#fb923c"
            delay={0.25}
            inView={inView}
          />
          <MetricBar
            label="After-Year Accuracy"
            value={reliability.siamese_val_after_accuracy}
            color="#fb923c"
            delay={0.35}
            inView={inView}
          />
        </div>

        {/* U-Net column */}
        <div>
          <p
            className="text-xs font-semibold tracking-widest uppercase text-[#A1A1AA] mb-1 mt-4 sm:mt-1 flex items-center gap-1.5"
            style={{ fontFamily: "Inter, sans-serif" }}
          >
            <Layers size={11} className="text-green-400" /> U-Net Change Detector
          </p>
          <MetricBar
            label="AUC"
            value={reliability.unet_val_auc}
            hint="Area under ROC curve"
            color="#4ade80"
            delay={0.05}
            inView={inView}
          />
          <MetricBar
            label="F1 Score"
            value={reliability.unet_mean_f1}
            color="#22c55e"
            delay={0.15}
            inView={inView}
          />
          <MetricBar
            label="Validation Accuracy"
            value={reliability.unet_val_accuracy}
            color="#16a34a"
            delay={0.25}
            inView={inView}
          />
          <MetricBar
            label="IoU"
            value={reliability.unet_mean_iou}
            hint="Intersection-over-union, changed pixels"
            color="#15803d"
            delay={0.35}
            inView={inView}
          />
        </div>
      </div>

      <div
        className="mt-5 flex items-start gap-2 px-3 py-2.5 rounded-xl"
        style={{ background: "rgba(74,222,128,0.05)", border: "1px solid rgba(74,222,128,0.1)" }}
      >
        <Info size={13} className="text-green-400 mt-0.5 shrink-0" />
        <p className="text-xs text-[#A1A1AA]" style={{ fontFamily: "Inter, sans-serif" }}>
          These figures reflect model performance on a held-out validation split
          recorded at training time — they describe the model itself, not the
          confidence of any single prediction shown above.
        </p>
      </div>
    </motion.div>
  );
}