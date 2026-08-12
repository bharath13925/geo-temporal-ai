/**
 * MapViewer.jsx  —  "Classic Tabs" static map viewer
 * ======================================================
 * Displays the 5 base-64 PNG maps returned by the Python service:
 *   beforeMap, afterMap, changeMap, transitionMap, confidenceMap
 *
 * FIX (Section G) — the legend used to be a permanently-visible box in
 * the bottom-left corner of the image. Replaced with the same compact
 * collapsible Legend toggle used by InteractiveMapViewer.jsx
 * (MapLegendToggle.jsx), for a consistent UX and so it never meaningfully
 * covers the image, especially in "All Transitions" mode where the
 * legend can otherwise grow long.
 *
 * Dynamic transition legend (unchanged from the previous fix): built from
 * `result.transition_stats`/`result.transition_colors` instead of a
 * fixed array, so it can never disagree with the map pixels or the
 * TransitionTable. `result` is an optional prop; omitting it just hides
 * the transition legend (fully backwards compatible).
 */

import { useState, useMemo } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Map, Layers, ArrowLeftRight, Gauge } from "lucide-react";
import { buildTransitionLegend } from "../utils/transitionColors";
import MapLegendToggle from "./MapLegendToggle";

const TABS = [
  { key: "beforeMap",     label: "Before",      icon: Map,          color: "#A1A1AA" },
  { key: "afterMap",      label: "After",       icon: Map,          color: "#A1A1AA" },
  { key: "changeMap",     label: "Change",      icon: ArrowLeftRight, color: "#EF4444" },
  { key: "transitionMap", label: "Transition",  icon: Layers,       color: "#F97316" },
  { key: "confidenceMap", label: "Confidence",  icon: Gauge,        color: "#A78BFA" },
];

// changeMap / confidenceMap are fixed tier scales from predict.py's
// coloring rules — genuinely static, unlike the transition legend.
const STATIC_LEGENDS = {
  beforeMap:     null,
  afterMap:      null,
  changeMap: [
    { color: "#EF4444", label: "Changed pixel" },
    { color: "#1e1e28", label: "No change" },
  ],
  confidenceMap: [
    { color: "#c83232", label: "Low confidence" },
    { color: "#dcb400", label: "Medium" },
    { color: "#32b450", label: "High confidence" },
  ],
};

/**
 * @param {object} maps - result.maps (base64 PNGs)
 * @param {number} yearStart / yearEnd
 * @param {object} [result] - full result object, used only to build the
 *   dynamic transition legend (falls back to no legend if omitted).
 * @param {object[]} [transitionStats] - result.transition_stats, if the
 *   caller prefers to pass it directly instead of the full result.
 */
export default function MapViewer({ maps, yearStart, yearEnd, result, transitionStats }) {
  const [active, setActive] = useState("changeMap");
  const [highlightedTransition, setHighlightedTransition] = useState(null);

  if (!maps) return null;

  const tabLabels = {
    beforeMap: `Before (${yearStart})`,
    afterMap:  `After (${yearEnd})`,
    changeMap: "Change Mask",
    transitionMap: "Transitions",
    confidenceMap: "Confidence",
  };

  const stats = transitionStats || result?.transition_stats || [];
  const transitionLegend = useMemo(
    () => (result ? buildTransitionLegend(result, stats) : []),
    [result, stats]
  );

  const legend = active === "transitionMap" ? transitionLegend : STATIC_LEGENDS[active];

  return (
    <motion.div
      initial={{ opacity: 0, y: 30 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.6, delay: 0.15 }}
      className="rounded-3xl overflow-hidden"
      style={{
        background: "rgba(255,255,255,0.025)",
        border: "1px solid rgba(255,255,255,0.08)",
        backdropFilter: "blur(20px)",
      }}
    >
      {/* Tab bar */}
      <div
        className="flex items-center gap-1 px-4 pt-4 pb-0 overflow-x-auto"
        role="tablist"
        aria-label="Map views"
        style={{ borderBottom: "1px solid rgba(255,255,255,0.06)" }}
      >
        {TABS.map(({ key, label, icon: Icon, color }) => (
          <button
            key={key}
            role="tab"
            aria-selected={active === key}
            onClick={() => setActive(key)}
            className="flex items-center gap-1.5 px-3.5 py-2.5 rounded-t-xl text-xs font-medium shrink-0 focus:outline-none transition-all cursor-pointer"
            style={{
              fontFamily: "Inter, sans-serif",
              color:      active === key ? color : "#A1A1AA",
              background: active === key ? "rgba(255,255,255,0.04)" : "transparent",
              borderBottom: active === key
                ? `2px solid ${color}`
                : "2px solid transparent",
            }}
          >
            <Icon size={13} />
            {tabLabels[key] ?? label}
          </button>
        ))}
      </div>

      {/* Map image */}
      <div className="relative p-4">
        <AnimatePresence mode="wait">
          <motion.div
            key={active}
            initial={{ opacity: 0, scale: 0.98 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.98 }}
            transition={{ duration: 0.25 }}
            className="relative rounded-2xl overflow-hidden"
            style={{ background: "#0a0a0f" }}
          >
            {maps[active] ? (
              <img
                src={maps[active]}
                alt={tabLabels[active]}
                className="w-full object-contain"
                style={{ maxHeight: 480, display: "block" }}
                loading="lazy"
              />
            ) : (
              <div
                className="flex items-center justify-center text-[#555] text-sm"
                style={{ height: 320, fontFamily: "Inter, sans-serif" }}
              >
                Map not available
              </div>
            )}

            {/* Legend toggle — collapsed by default, never covers the image */}
            <MapLegendToggle
              legend={legend}
              title={tabLabels[active] ?? "Legend"}
              highlighted={active === "transitionMap" ? highlightedTransition : null}
              onHighlight={active === "transitionMap" ? setHighlightedTransition : undefined}
              position="top-3 right-3"
            />
          </motion.div>
        </AnimatePresence>
      </div>
    </motion.div>
  );
}