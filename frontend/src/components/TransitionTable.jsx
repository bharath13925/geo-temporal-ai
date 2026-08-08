/**
 * TransitionTable.jsx  —  Chunk 11 (Semantic Transitions)  [UI/UX overhaul]
 * =============================================================================
 * Shows top land-use transitions as a proper ranked TABLE:
 *   Rank | Transition | Area (ha) | % of changed pixels
 * Animated row-by-row reveal, hover highlight, and a mini progress bar
 * baked into each row for quick visual scanning.
 */

import { motion } from "framer-motion";
import { ArrowRight, Layers } from "lucide-react";

const CLASS_COLORS = {
  0: "#0061FF",   // Water
  1: "#00A800",   // Trees
  2: "#7AB600",   // Grass
  3: "#4E7A00",   // Flooded Veg
  4: "#FFD800",   // Crops
  5: "#946724",   // Shrub
  6: "#FF5050",   // Built Area
  7: "#C8B48C",   // Bare Ground
  8: "#FFFFFF",   // Snow & Ice
};

function ClassBadge({ name, classId }) {
  const color = CLASS_COLORS[classId] ?? "#A1A1AA";
  return (
    <span
      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium whitespace-nowrap"
      style={{
        background: `${color}18`,
        border: `1px solid ${color}30`,
        color,
        fontFamily: "Inter, sans-serif",
      }}
    >
      <span className="w-2 h-2 rounded-full shrink-0" style={{ background: color }} />
      {name}
    </span>
  );
}

export default function TransitionTable({ transitions = [], totalChanged = 0 }) {
  if (!transitions.length) return null;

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
        <motion.div
          className="w-9 h-9 rounded-xl flex items-center justify-center"
          style={{ background: "rgba(249,115,22,0.12)", border: "1px solid rgba(249,115,22,0.2)" }}
          whileHover={{ scale: 1.1, rotate: -8 }}
        >
          <Layers size={17} className="text-orange-400" />
        </motion.div>
        <div>
          <h3 className="text-sm font-semibold text-white" style={{ fontFamily: "Poppins, sans-serif" }}>
            Semantic Land-Use Transitions
          </h3>
          <p className="text-xs text-[#A1A1AA]" style={{ fontFamily: "Inter, sans-serif" }}>
            Dominant class-to-class changes · Siamese CNN output
          </p>
        </div>
      </div>

      {/* Table */}
      <div className="overflow-x-auto -mx-2 px-2">
        <table className="w-full border-collapse min-w-[480px]">
          <thead>
            <tr style={{ borderBottom: "1px solid rgba(255,255,255,0.08)" }}>
              {["Rank", "Transition", "Area (ha)", "% of change"].map((h, i) => (
                <th
                  key={h}
                  className={`pb-2.5 text-xs font-semibold tracking-wider uppercase text-[#666] ${
                    i === 0 ? "text-left w-10" : i === 1 ? "text-left" : "text-right"
                  }`}
                  style={{ fontFamily: "Inter, sans-serif" }}
                >
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {transitions.map((t, i) => {
              const pct = totalChanged > 0 ? (t.pixel_count / totalChanged) * 100 : 0;
              const areaHa = (t.pixel_count * 100) / 10_000; // 10m x 10m pixels
              return (
                <motion.tr
                  key={i}
                  initial={{ opacity: 0, x: -16 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ duration: 0.35, delay: 0.04 * i }}
                  whileHover={{ backgroundColor: "rgba(255,255,255,0.03)" }}
                  className="cursor-default"
                  style={{ borderBottom: "1px solid rgba(255,255,255,0.04)" }}
                >
                  <td className="py-2.5">
                    <span
                      className="w-6 h-6 rounded-lg flex items-center justify-center text-xs font-bold"
                      style={{
                        background: i === 0 ? "rgba(239,68,68,0.15)" : "rgba(255,255,255,0.06)",
                        color: i === 0 ? "#f87171" : "#777",
                        fontFamily: "Inter, sans-serif",
                      }}
                    >
                      {i + 1}
                    </span>
                  </td>
                  <td className="py-2.5">
                    <div className="flex items-center gap-2 flex-wrap">
                      <ClassBadge name={t.from_name} classId={t.from_class} />
                      <ArrowRight size={13} className="text-[#555] shrink-0" />
                      <ClassBadge name={t.to_name} classId={t.to_class} />
                    </div>
                  </td>
                  <td
                    className="py-2.5 text-right text-sm font-semibold text-white whitespace-nowrap"
                    style={{ fontFamily: "Poppins, sans-serif" }}
                  >
                    {areaHa.toLocaleString(undefined, { maximumFractionDigits: 1 })}
                  </td>
                  <td className="py-2.5 text-right">
                    <div className="flex items-center justify-end gap-2">
                      <div
                        className="h-1.5 rounded-full overflow-hidden hidden sm:block"
                        style={{ width: 56, background: "rgba(255,255,255,0.07)" }}
                      >
                        <motion.div
                          className="h-full rounded-full"
                          style={{ background: "linear-gradient(90deg, #EF4444, #F97316)" }}
                          initial={{ width: 0 }}
                          animate={{ width: `${pct}%` }}
                          transition={{ duration: 0.7, delay: 0.04 * i + 0.1 }}
                        />
                      </div>
                      <span
                        className="text-xs text-[#A1A1AA] w-12 text-right shrink-0"
                        style={{ fontFamily: "Inter, sans-serif" }}
                      >
                        {pct.toFixed(1)}%
                      </span>
                    </div>
                  </td>
                </motion.tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </motion.div>
  );
}