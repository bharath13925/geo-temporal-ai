/**
 * ClassDistributionChart.jsx
 * ==========================
 * Side-by-side class distribution bars for before / after years, PLUS a
 * toggleable per-year animated donut (pie) chart view — switchable via a
 * small segmented control so reviewers can see whichever representation
 * is clearest for their purpose.
 */

import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { BarChart3, PieChart as PieIcon, BarChart2 } from "lucide-react";

const CLASS_ORDER = [
  "Water","Trees","Grass","Flooded Vegetation",
  "Crops","Shrub & Scrub","Built Area","Bare Ground","Snow & Ice",
];
const CLASS_COLORS_HEX = {
  Water:               "#0061FF",
  Trees:               "#00A800",
  Grass:               "#7AB600",
  "Flooded Vegetation":"#4E7A00",
  Crops:               "#FFD800",
  "Shrub & Scrub":     "#946724",
  "Built Area":        "#FF5050",
  "Bare Ground":       "#C8B48C",
  "Snow & Ice":        "#FFFFFF",
};

function Bar({ label, before, after, color, delay }) {
  const bPct = before?.percentage ?? 0;
  const aPct = after?.percentage  ?? 0;
  if (bPct === 0 && aPct === 0) return null;

  return (
    <motion.div
      initial={{ opacity: 0, x: -10 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ duration: 0.4, delay }}
      className="flex items-center gap-3 py-1.5"
    >
      {/* Class label */}
      <div
        className="flex items-center gap-1.5 w-36 shrink-0"
        style={{ fontFamily: "Inter, sans-serif" }}
      >
        <span
          className="w-2.5 h-2.5 rounded-sm shrink-0"
          style={{ background: color }}
        />
        <span className="text-xs text-[#A1A1AA] truncate">{label}</span>
      </div>

      {/* Before bar */}
      <div className="flex-1 flex flex-col gap-1">
        <div
          className="h-2 rounded-full overflow-hidden"
          style={{ background: "rgba(255,255,255,0.06)" }}
          title={`Before: ${bPct.toFixed(1)}%`}
        >
          <motion.div
            className="h-full rounded-full"
            style={{ background: color, opacity: 0.55 }}
            initial={{ width: 0 }}
            animate={{ width: `${bPct}%` }}
            transition={{ duration: 0.7, delay: delay + 0.1 }}
          />
        </div>
        <div
          className="h-2 rounded-full overflow-hidden"
          style={{ background: "rgba(255,255,255,0.06)" }}
          title={`After: ${aPct.toFixed(1)}%`}
        >
          <motion.div
            className="h-full rounded-full"
            style={{ background: color }}
            initial={{ width: 0 }}
            animate={{ width: `${aPct}%` }}
            transition={{ duration: 0.7, delay: delay + 0.18 }}
          />
        </div>
      </div>

      {/* Percentages */}
      <div className="text-right w-16 shrink-0" style={{ fontFamily: "Inter, sans-serif" }}>
        <div className="text-xs text-[#555]">{bPct.toFixed(1)}%</div>
        <div className="text-xs text-white font-medium">{aPct.toFixed(1)}%</div>
      </div>
    </motion.div>
  );
}

// ── Animated SVG donut chart for a single year's class distribution ───────
function Donut({ dist, year, accentDelay = 0 }) {
  const entries = CLASS_ORDER
    .map(name => ({ name, pct: dist?.[name]?.percentage ?? 0, color: CLASS_COLORS_HEX[name] }))
    .filter(e => e.pct > 0)
    .sort((a, b) => b.pct - a.pct);

  const R = 70;
  const C = 2 * Math.PI * R;
  let cumulative = 0;

  return (
    <div className="flex flex-col items-center">
      <p className="text-xs font-semibold text-[#A1A1AA] mb-3" style={{ fontFamily: "Inter, sans-serif" }}>
        {year}
      </p>
      <div className="relative" style={{ width: 170, height: 170 }}>
        <svg viewBox="0 0 170 170" className="w-full h-full -rotate-90">
          <circle cx="85" cy="85" r={R} fill="none" stroke="rgba(255,255,255,0.05)" strokeWidth="20" />
          {entries.map((e, i) => {
            const dash = (e.pct / 100) * C;
            const offset = (cumulative / 100) * C;
            cumulative += e.pct;
            return (
              <motion.circle
                key={e.name}
                cx="85" cy="85" r={R}
                fill="none"
                stroke={e.color}
                strokeWidth="20"
                strokeDasharray={`${dash} ${C - dash}`}
                initial={{ strokeDashoffset: C, opacity: 0 }}
                animate={{ strokeDashoffset: -offset, opacity: 1 }}
                transition={{ duration: 0.9, delay: accentDelay + i * 0.08, ease: [0.16, 1, 0.3, 1] }}
                strokeLinecap={entries.length === 1 ? "butt" : "butt"}
              />
            );
          })}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-lg font-bold text-white" style={{ fontFamily: "Poppins, sans-serif" }}>
            {entries[0]?.pct.toFixed(0)}%
          </span>
          <span className="text-[10px] text-[#666] text-center px-4" style={{ fontFamily: "Inter, sans-serif" }}>
            {entries[0]?.name}
          </span>
        </div>
      </div>
      {/* mini legend */}
      <div className="flex flex-wrap justify-center gap-x-3 gap-y-1 mt-4 max-w-[200px]">
        {entries.slice(0, 5).map(e => (
          <span key={e.name} className="flex items-center gap-1 text-[10px] text-[#A1A1AA]" style={{ fontFamily: "Inter, sans-serif" }}>
            <span className="w-1.5 h-1.5 rounded-full" style={{ background: e.color }} />
            {e.name} {e.pct.toFixed(0)}%
          </span>
        ))}
      </div>
    </div>
  );
}

export default function ClassDistributionChart({ distBefore, distAfter, yearStart, yearEnd }) {
  const [view, setView] = useState("bars"); // bars | donuts
  if (!distBefore || !distAfter) return null;

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5, delay: 0.25 }}
      className="rounded-3xl p-6 sm:p-8"
      style={{
        background: "rgba(255,255,255,0.025)",
        border: "1px solid rgba(255,255,255,0.08)",
        backdropFilter: "blur(20px)",
      }}
    >
      {/* Header */}
      <div className="flex items-center justify-between flex-wrap gap-3 mb-1">
        <div className="flex items-center gap-3">
          <motion.div
            className="w-9 h-9 rounded-xl flex items-center justify-center"
            style={{ background: "rgba(239,68,68,0.12)", border: "1px solid rgba(239,68,68,0.2)" }}
            whileHover={{ scale: 1.1, rotate: 8 }}
          >
            <BarChart3 size={17} className="text-red-400" />
          </motion.div>
          <div>
            <h3 className="text-sm font-semibold text-white" style={{ fontFamily: "Poppins, sans-serif" }}>
              Land-Use Distribution
            </h3>
            <p className="text-xs text-[#A1A1AA]" style={{ fontFamily: "Inter, sans-serif" }}>
              Coverage percentage per land-cover class
            </p>
          </div>
        </div>

        {/* View toggle */}
        <div
          className="flex items-center gap-1 p-1 rounded-xl"
          style={{ background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.08)" }}
        >
          {[
            { id: "bars", icon: BarChart2, label: "Compare" },
            { id: "donuts", icon: PieIcon, label: "Per Year" },
          ].map(opt => (
            <button
              key={opt.id}
              onClick={() => setView(opt.id)}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-all cursor-pointer focus:outline-none"
              style={{
                fontFamily: "Inter, sans-serif",
                background: view === opt.id ? "rgba(239,68,68,0.15)" : "transparent",
                color: view === opt.id ? "#f87171" : "#A1A1AA",
              }}
            >
              <opt.icon size={12} /> {opt.label}
            </button>
          ))}
        </div>
      </div>

      <AnimatePresence mode="wait">
        {view === "bars" ? (
          <motion.div
            key="bars"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.25 }}
          >
            {/* Legend for dual bar */}
            <div className="flex items-center gap-4 mb-4 mt-3 ml-[152px]">
              <div className="flex items-center gap-1.5">
                <div className="w-6 h-2 rounded-full bg-[#A1A1AA] opacity-55" />
                <span className="text-xs text-[#555]" style={{ fontFamily: "Inter, sans-serif" }}>
                  {yearStart}
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                <div className="w-6 h-2 rounded-full bg-white" />
                <span className="text-xs text-[#A1A1AA]" style={{ fontFamily: "Inter, sans-serif" }}>
                  {yearEnd}
                </span>
              </div>
            </div>

            <div className="flex flex-col">
              {CLASS_ORDER.map((name, i) => (
                <Bar
                  key={name}
                  label={name}
                  before={distBefore[name]}
                  after={distAfter[name]}
                  color={CLASS_COLORS_HEX[name] ?? "#A1A1AA"}
                  delay={0.04 * i}
                />
              ))}
            </div>
          </motion.div>
        ) : (
          <motion.div
            key="donuts"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.25 }}
            className="flex flex-wrap justify-center gap-8 mt-4"
          >
            <Donut dist={distBefore} year={yearStart} accentDelay={0} />
            <Donut dist={distAfter} year={yearEnd} accentDelay={0.2} />
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}