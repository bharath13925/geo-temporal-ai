/**
 * ExplanationPanel.jsx  —  Chunk 14 (Explainable AI)  [UI/UX overhaul]
 * ========================================================================
 * Shows human-readable explanation bullets from the inference engine,
 * PLUS a new visual "Why was this detected?" strip with animated progress
 * bars for NDVI change, NDBI change, neighbour agreement, and spatial
 * confidence — extracted from the same `result` object already passed
 * down to sibling panels.
 */

import { useRef } from "react";
import { motion, useInView } from "framer-motion";
import { Brain, Info, Leaf, Building2, Users, Gauge } from "lucide-react";

function EvidenceBar({ icon: Icon, label, pct, displayValue, color, delay, inView }) {
  return (
    <div className="flex-1 min-w-[140px]">
      <div className="flex items-center justify-between mb-1.5">
        <span className="flex items-center gap-1.5 text-xs text-[#A1A1AA]" style={{ fontFamily: "Inter, sans-serif" }}>
          <Icon size={12} style={{ color }} />
          {label}
        </span>
        <span className="text-xs font-bold" style={{ fontFamily: "Poppins, sans-serif", color }}>
          {displayValue}
        </span>
      </div>
      <div className="h-1.5 rounded-full overflow-hidden" style={{ background: "rgba(255,255,255,0.07)" }}>
        <motion.div
          className="h-full rounded-full"
          style={{ background: color }}
          initial={{ width: 0 }}
          animate={{ width: inView ? `${Math.min(Math.abs(pct), 100)}%` : 0 }}
          transition={{ duration: 0.9, delay, ease: [0.16, 1, 0.3, 1] }}
        />
      </div>
    </div>
  );
}

export default function ExplanationPanel({ explanations = [], result = null }) {
  const ref = useRef(null);
  const inView = useInView(ref, { once: true, margin: "-60px" });

  if (!explanations.length) return null;

  const ndviPct   = result ? Math.abs((result.ndvi_change ?? 0) * 100) : null;
  const ndbiPct   = result ? Math.abs((result.ndbi_change ?? 0) * 100) : null;
  const confPct   = result?.mean_confidence ?? null;
  const verification = result?.verification;
  const neighborPct = verification?.strongly_verified_pct ?? null;

  const hasEvidence = ndviPct !== null || ndbiPct !== null || confPct !== null || neighborPct !== null;

  return (
    <motion.div
      ref={ref}
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5, delay: 0.2 }}
      className="rounded-3xl p-6 sm:p-8"
      style={{
        background: "rgba(255,255,255,0.025)",
        border: "1px solid rgba(255,255,255,0.08)",
        backdropFilter: "blur(20px)",
      }}
    >
      {/* Header */}
      <div className="flex items-center gap-3 mb-5">
        <motion.div
          className="w-9 h-9 rounded-xl flex items-center justify-center"
          style={{ background: "rgba(167,139,250,0.12)", border: "1px solid rgba(167,139,250,0.2)" }}
          whileHover={{ rotate: 10, scale: 1.1 }}
        >
          <Brain size={17} className="text-purple-400" />
        </motion.div>
        <div>
          <h3 className="text-sm font-semibold text-white" style={{ fontFamily: "Poppins, sans-serif" }}>
            Explainable AI — Why was this detected?
          </h3>
          <p className="text-xs text-[#A1A1AA]" style={{ fontFamily: "Inter, sans-serif" }}>
            Natural-language reasoning from spectral + spatial analysis
          </p>
        </div>
      </div>

      {/* Visual evidence strip */}
      {hasEvidence && (
        <div
          className="flex flex-wrap gap-5 mb-6 p-4 rounded-2xl"
          style={{ background: "rgba(255,255,255,0.025)", border: "1px solid rgba(255,255,255,0.06)" }}
        >
          {ndviPct !== null && (
            <EvidenceBar
              icon={Leaf}
              label="NDVI Change"
              pct={ndviPct}
              displayValue={`${result.ndvi_change < 0 ? "↓" : "↑"} ${ndviPct.toFixed(1)}%`}
              color="#4ade80"
              delay={0.05}
              inView={inView}
            />
          )}
          {ndbiPct !== null && (
            <EvidenceBar
              icon={Building2}
              label="NDBI Change"
              pct={ndbiPct}
              displayValue={`${result.ndbi_change > 0 ? "↑" : "↓"} ${ndbiPct.toFixed(1)}%`}
              color="#F97316"
              delay={0.15}
              inView={inView}
            />
          )}
          {neighborPct !== null && (
            <EvidenceBar
              icon={Users}
              label="Spectrally Verified"
              pct={neighborPct}
              displayValue={`${neighborPct.toFixed(0)}%`}
              color="#60a5fa"
              delay={0.25}
              inView={inView}
            />
          )}
          {confPct !== null && (
            <EvidenceBar
              icon={Gauge}
              label="Spatial Confidence"
              pct={confPct}
              displayValue={`${confPct.toFixed(1)}%`}
              color="#EF4444"
              delay={0.35}
              inView={inView}
            />
          )}
        </div>
      )}

      {/* Bullet list */}
      <ul className="flex flex-col gap-3">
        {explanations.map((text, i) => (
          <motion.li
            key={i}
            initial={{ opacity: 0, x: -16 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.4, delay: 0.05 * i }}
            className="flex items-start gap-3"
          >
            <span
              className="shrink-0 w-5 h-5 rounded-full flex items-center justify-center mt-0.5 text-xs font-bold text-white"
              style={{ background: "linear-gradient(135deg, #A78BFA, #7C3AED)" }}
            >
              {i + 1}
            </span>
            <p
              className="text-sm text-[#D4D4D8] leading-relaxed"
              style={{ fontFamily: "Inter, sans-serif" }}
            >
              {text}
            </p>
          </motion.li>
        ))}
      </ul>

      {/* Disclaimer */}
      <div
        className="mt-5 flex items-start gap-2 px-3 py-2.5 rounded-xl"
        style={{ background: "rgba(167,139,250,0.05)", border: "1px solid rgba(167,139,250,0.1)" }}
      >
        <Info size={13} className="text-purple-400 mt-0.5 shrink-0" />
        <p
          className="text-xs text-[#A1A1AA]"
          style={{ fontFamily: "Inter, sans-serif" }}
        >
          Explanations are generated from model probability maps, NDVI/NDBI
          spectral verification, and 3×3 spatial neighbourhood analysis.
          Confidence reflects model certainty, spatial coherence, and spectral
          support combined.
        </p>
      </div>
    </motion.div>
  );
}