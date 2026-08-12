/**
 * ClassLegend.jsx
 * ==================
 * Simple, always-visible legend mapping Dynamic World class colors to
 * names — many reviewers won't know what each map color represents
 * without this.
 *
 * FIX (Section K — centralized land-cover color mapping, kept separate
 * from transition colors): colors now come from utils/landCoverColors.js,
 * which itself prefers the backend-authoritative `result.class_colors`/
 * `result.class_names` when a `result` is available, falling back to a
 * static mirror otherwise (e.g. this component is also shown on the
 * "Analyze" tab before any analysis has run, with no result yet).
 */

import { motion } from "framer-motion";
import { Palette } from "lucide-react";
import { getLandCoverClasses } from "../utils/landCoverColors";

export default function ClassLegend({ compact = false, result = null }) {
  const classes = getLandCoverClasses(result);

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4 }}
      className={compact ? "" : "rounded-3xl p-6"}
      style={
        compact
          ? {}
          : {
              background: "rgba(255,255,255,0.025)",
              border: "1px solid rgba(255,255,255,0.08)",
              backdropFilter: "blur(20px)",
            }
      }
    >
      {!compact && (
        <div className="flex items-center gap-3 mb-4">
          <motion.div
            className="w-9 h-9 rounded-xl flex items-center justify-center"
            style={{ background: "rgba(96,165,250,0.12)", border: "1px solid rgba(96,165,250,0.2)" }}
            whileHover={{ scale: 1.1, rotate: -10 }}
          >
            <Palette size={16} className="text-blue-400" />
          </motion.div>
          <div>
            <h3 className="text-sm font-semibold text-white" style={{ fontFamily: "Poppins, sans-serif" }}>
              Class Legend
            </h3>
            <p className="text-xs text-[#A1A1AA]" style={{ fontFamily: "Inter, sans-serif" }}>
              Dynamic World land-cover colors
            </p>
          </div>
        </div>
      )}

      <div className={`flex flex-wrap gap-2 ${compact ? "" : ""}`}>
        {classes.map((c, i) => (
          <motion.div
            key={c.name}
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.3, delay: i * 0.04 }}
            whileHover={{ scale: 1.05, y: -1 }}
            className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg cursor-default"
            style={{ background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.07)" }}
          >
            <span
              className="w-3 h-3 rounded-sm shrink-0"
              style={{ background: c.color, border: c.color === "#FFFFFF" ? "1px solid rgba(255,255,255,0.3)" : "none" }}
            />
            <span className="text-xs text-[#D4D4D8] whitespace-nowrap" style={{ fontFamily: "Inter, sans-serif" }}>
              {c.name}
            </span>
          </motion.div>
        ))}
      </div>
    </motion.div>
  );
}