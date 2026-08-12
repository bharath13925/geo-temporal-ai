/**
 * TransitionFilter.jsx
 * =======================
 * Filters the Semantic Land-Use Transitions table (Section D/E). Options
 * are built dynamically from whatever transitions this specific result
 * actually contains — never a hard-coded list, so it can never show a
 * transition that didn't happen or omit one that did.
 *
 * FIX (Section C — "MAIN PROBLEM 1"): this used to render a native
 * <select>, which on many browsers/OSes pops up as a large, unstyled,
 * white box that clashes with the dark UI. Replaced with the shared
 * dark-themed, keyboard-accessible Dropdown component
 * (components/ui/Dropdown.jsx) — same filtering behavior, same exported
 * helper functions, only the control itself changed.
 *
 * FIX (Section F/U — color consistency): each option now shows a color
 * swatch matching that transition's color on the Transition Map/legend/
 * table (getTransitionColor) — so the dropdown itself communicates
 * transition identity via the same shared color everywhere else does.
 *
 * SAME SCOPE NOTE as before: this genuinely filters the Transition Table
 * (a real, per-region/per-row dataset). It cannot re-render the
 * transitionMap PNG to show only one transition's pixels, since that
 * raster arrives pre-colored with no per-pixel class labels attached to
 * it client-side — that would need predict.py to return the raw
 * transition_map array (a full H×W integer grid), which isn't practical
 * to ship over JSON and isn't part of this change.
 */

import Dropdown from "./ui/Dropdown";
import { ArrowRightLeft } from "lucide-react";
import { getTransitionColor } from "../utils/transitionColors";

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

export default function TransitionFilter({ transitionStats = [], value, onChange, result = null }) {
  const uniqueTransitions = getUniqueTransitions(transitionStats);
  if (!uniqueTransitions.length) return null;

  const options = [
    { value: "all", label: "All Transitions" },
    ...uniqueTransitions.map((t) => ({
      value: t.label,
      label: t.label,
      color: getTransitionColor(result, t.label, t.from_name, t.to_name),
    })),
  ];

  return (
    <div className="flex items-center gap-2 flex-wrap">
      <span className="flex items-center gap-1.5 text-xs text-[#A1A1AA]" style={{ fontFamily: "Inter, sans-serif" }}>
        <ArrowRightLeft size={12} /> Transition:
      </span>
      <Dropdown value={value} onChange={onChange} options={options} ariaLabel="Transition filter" />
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