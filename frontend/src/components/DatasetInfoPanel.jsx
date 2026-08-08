/**
 * DatasetInfoPanel.jsx
 * =======================
 * Compact "Dataset Information" side panel — satellite source, label
 * source, year range, spatial resolution, and class count. The kind of
 * provenance info reviewers/examiners reliably ask about.
 */

import { motion } from "framer-motion";
import { Database, Satellite, Tags, Ruler, Calendar, Layers3 } from "lucide-react";

const ROWS = [
  { icon: Satellite, label: "Satellite", value: "Sentinel-2" },
  { icon: Tags,       label: "Labels",    value: "Dynamic World" },
  { icon: Calendar,   label: "Years",     value: "2017 – 2025" },
  { icon: Ruler,      label: "Resolution", value: "10 m / pixel" },
  { icon: Layers3,    label: "Classes",   value: "9" },
];

export default function DatasetInfoPanel({ stats }) {
  const sampleCount = stats?.n_samples;
  const patchSize = stats?.patch_size;

  return (
    <motion.div
      initial={{ opacity: 0, x: 16 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ duration: 0.5 }}
      whileHover={{ y: -2 }}
      className="rounded-3xl p-6 relative overflow-hidden"
      style={{
        background: "rgba(255,255,255,0.025)",
        border: "1px solid rgba(255,255,255,0.08)",
        backdropFilter: "blur(20px)",
        transition: "border-color 0.3s",
      }}
    >
      <div
        className="absolute inset-0 pointer-events-none"
        style={{ background: "linear-gradient(135deg, rgba(239,68,68,0.04) 0%, transparent 60%)" }}
      />

      <div className="relative">
        <div className="flex items-center gap-3 mb-5">
          <motion.div
            className="w-9 h-9 rounded-xl flex items-center justify-center"
            style={{ background: "rgba(239,68,68,0.12)", border: "1px solid rgba(239,68,68,0.2)" }}
            whileHover={{ rotate: -10, scale: 1.1 }}
          >
            <Database size={16} className="text-red-400" />
          </motion.div>
          <div>
            <h3 className="text-sm font-semibold text-white" style={{ fontFamily: "Poppins, sans-serif" }}>
              Dataset Information
            </h3>
            <p className="text-xs text-[#A1A1AA]" style={{ fontFamily: "Inter, sans-serif" }}>
              Source & provenance
            </p>
          </div>
        </div>

        <div className="flex flex-col gap-1">
          {ROWS.map((row, i) => (
            <motion.div
              key={row.label}
              initial={{ opacity: 0, x: 10 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ duration: 0.35, delay: 0.06 * i }}
              whileHover={{ x: 3 }}
              className="flex items-center justify-between py-2.5 cursor-default"
              style={{ borderBottom: i < ROWS.length - 1 ? "1px solid rgba(255,255,255,0.05)" : "none" }}
            >
              <span className="flex items-center gap-2 text-xs text-[#A1A1AA]" style={{ fontFamily: "Inter, sans-serif" }}>
                <row.icon size={13} className="text-[#666]" />
                {row.label}
              </span>
              <span className="text-sm font-medium text-white" style={{ fontFamily: "Inter, sans-serif" }}>
                {row.value}
              </span>
            </motion.div>
          ))}

          {sampleCount && (
            <motion.div
              initial={{ opacity: 0, x: 10 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ duration: 0.35, delay: 0.06 * ROWS.length }}
              whileHover={{ x: 3 }}
              className="flex items-center justify-between py-2.5 cursor-default"
            >
              <span className="text-xs text-[#A1A1AA]" style={{ fontFamily: "Inter, sans-serif" }}>
                Training Patches
              </span>
              <span className="text-sm font-medium text-white" style={{ fontFamily: "Inter, sans-serif" }}>
                {sampleCount.toLocaleString()}{patchSize ? ` (${patchSize}×${patchSize}px)` : ""}
              </span>
            </motion.div>
          )}
        </div>
      </div>
    </motion.div>
  );
}