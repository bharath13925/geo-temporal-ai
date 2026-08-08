/**
 * TransitionFilter.jsx
 * =======================
 * Prompt 8 — Transition filter (e.g. "Trees → Built Area"), purely
 * client-side, no re-inference. Options are built dynamically from
 * whatever transitions this specific result actually contains — nothing
 * hardcoded, so it never shows a transition that didn't happen.
 *
 * SAME SCOPE NOTE as ConfidenceFilter.jsx: this genuinely filters the
 * Transition Table and the Change Hotspots list/stats (both are
 * per-region/per-row data your API already returns). It can't re-render
 * the transitionMap PNG to show only one transition's pixels, since that
 * raster arrives pre-colored with no per-pixel class labels attached —
 * that would need predict.py to return the raw transition_map array (or
 * per-transition mask layers) instead of a flattened PNG.
 */

import { ArrowRightLeft } from "lucide-react";

/** Unique transitions actually present in this result, in the order
 *  predict.py already ranked them (by pixel count, descending). */
export function getUniqueTransitions(transitionStats = []) {
  const seen = new Map();
  transitionStats.forEach((t) => {
    if (t?.label && !seen.has(t.label)) seen.set(t.label, t);
  });
  return Array.from(seen.values());
}

/** Filters any array of objects carrying a `.label` (transition_stats rows)
 *  or `.transition` (change_hotspots entries) field. */
export function filterByTransition(items = [], selectedLabel) {
  if (!selectedLabel || selectedLabel === "all") return items;
  return items.filter((item) => item.label === selectedLabel || item.transition === selectedLabel);
}

export default function TransitionFilter({ transitionStats = [], value, onChange }) {
  const options = getUniqueTransitions(transitionStats);
  if (!options.length) return null;

  return (
    <div className="flex items-center gap-2 flex-wrap">
      <span className="flex items-center gap-1.5 text-xs text-[#A1A1AA]" style={{ fontFamily: "Inter, sans-serif" }}>
        <ArrowRightLeft size={12} /> Transition:
      </span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="text-xs rounded-lg px-3 py-1.5 text-white cursor-pointer focus:outline-none max-w-[220px]"
        style={{ background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.1)", fontFamily: "Inter, sans-serif" }}
      >
        <option value="all">All Transitions</option>
        {options.map((t) => (
          <option key={t.label} value={t.label}>{t.label}</option>
        ))}
      </select>
      {value !== "all" && (
        <button
          onClick={() => onChange("all")}
          className="text-xs text-[#666] hover:text-white transition-colors cursor-pointer"
          style={{ fontFamily: "Inter, sans-serif" }}
        >
          Clear
        </button>
      )}
    </div>
  );
}