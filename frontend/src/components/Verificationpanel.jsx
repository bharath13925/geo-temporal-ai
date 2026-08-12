/**
 * VerificationPanel.jsx
 * =======================
 * Surfaces the NDVI/NDBI change-verification layer: cross-checks the
 * U-Net change mask against real spectral evidence and shows exactly how
 * much the raw model confidence was scaled down for weakly-supported
 * changes (suppressing false positives instead of silently reporting an
 * unverified confidence number).
 */

import { motion } from "framer-motion";
import { Leaf, ArrowRight, CheckCircle2, AlertCircle } from "lucide-react";

function Stat({ label, value, color = "#fff" }) {
  return (
    <div className="flex flex-col gap-1">
      <p className="text-xs text-[#A1A1AA]" style={{ fontFamily: "Inter, sans-serif" }}>
        {label}
      </p>
      <p
        className="text-lg font-bold leading-tight"
        style={{ fontFamily: "Poppins, sans-serif", color }}
      >
        {value}
      </p>
    </div>
  );
}

export default function VerificationPanel({ verification }) {
  if (!verification || verification.changed_pixels_checked === 0) return null;

  const {
    strongly_verified_pct,
    mean_confidence_before_pct,
    mean_confidence_after_pct,
    confidence_adjustment_pct,
    summary,
  } = verification;

  const wasAdjusted = confidence_adjustment_pct > 0.5;
  const verificationColor =
    strongly_verified_pct >= 70 ? "#4ade80" : strongly_verified_pct >= 40 ? "#facc15" : "#f87171";

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5, delay: 0.1 }}
      className="rounded-3xl p-6 sm:p-8"
      style={{
        background: "rgba(255,255,255,0.025)",
        border: "1px solid rgba(255,255,255,0.08)",
        backdropFilter: "blur(20px)",
      }}
    >
      {/* Header */}
      <div className="flex items-center gap-3 mb-5">
        <div
          className="w-9 h-9 rounded-xl flex items-center justify-center"
          style={{ background: "rgba(74,222,128,0.12)", border: "1px solid rgba(74,222,128,0.2)" }}
        >
          <Leaf size={17} className="text-green-400" />
        </div>
        <div>
          <h3 className="text-sm font-semibold text-white" style={{ fontFamily: "Poppins, sans-serif" }}>
            NDVI / NDBI Spectral Verification
          </h3>
          <p className="text-xs text-[#A1A1AA]" style={{ fontFamily: "Inter, sans-serif" }}>
            Cross-checks U-Net's change mask against real spectral evidence
          </p>
        </div>
      </div>

      {/* Stats row */}
      <div className="grid grid-cols-3 gap-4 mb-6">
        <Stat
          label="Spectrally Verified"
          value={`${strongly_verified_pct}%`}
          color={verificationColor}
        />
        <Stat
          label="Confidence Before"
          value={`${mean_confidence_before_pct}%`}
          color="#A1A1AA"
        />
        <Stat
          label="Confidence After"
          value={`${mean_confidence_after_pct}%`}
        />
      </div>

      {/* Before -> After visual bar */}
      <div
        className="flex items-center gap-3 mb-5 px-4 py-3.5 rounded-2xl"
        style={{ background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.06)" }}
      >
        <div className="flex-1">
          <p className="text-xs text-[#666] mb-1.5" style={{ fontFamily: "Inter, sans-serif" }}>
            Raw model confidence
          </p>
          <div className="h-2 rounded-full overflow-hidden" style={{ background: "rgba(255,255,255,0.07)" }}>
            <div
              className="h-full rounded-full"
              style={{ width: `${mean_confidence_before_pct}%`, background: "#71717a" }}
            />
          </div>
        </div>
        <ArrowRight size={16} className="text-[#555] shrink-0" />
        <div className="flex-1">
          <p className="text-xs text-[#666] mb-1.5" style={{ fontFamily: "Inter, sans-serif" }}>
            Spectrally-verified confidence
          </p>
          <div className="h-2 rounded-full overflow-hidden" style={{ background: "rgba(255,255,255,0.07)" }}>
            <div
              className="h-full rounded-full"
              style={{
                width: `${mean_confidence_after_pct}%`,
                background: "linear-gradient(90deg, #22c55e, #4ade80)",
              }}
            />
          </div>
        </div>
      </div>

      {/* Summary callout */}
      <div
        className="flex items-start gap-2.5 px-4 py-3 rounded-xl"
        style={{
          background: wasAdjusted ? "rgba(234,179,8,0.06)" : "rgba(74,222,128,0.06)",
          border: wasAdjusted ? "1px solid rgba(234,179,8,0.15)" : "1px solid rgba(74,222,128,0.15)",
        }}
      >
        {wasAdjusted ? (
          <AlertCircle size={15} className="text-yellow-400 mt-0.5 shrink-0" />
        ) : (
          <CheckCircle2 size={15} className="text-green-400 mt-0.5 shrink-0" />
        )}
        <p className="text-sm text-[#D4D4D8] leading-relaxed" style={{ fontFamily: "Inter, sans-serif" }}>
          {summary}
          {wasAdjusted && (
            <span className="text-[#A1A1AA]">
              {" "}This prevents reporting an inflated confidence score for changes
              the model flagged but spectral evidence does not clearly support.
            </span>
          )}
        </p>
      </div>
    </motion.div>
  );
}

