/**
 * MapViewer.jsx  —  Chunk 17 (Visualization Maps)
 * =================================================
 * Displays the 5 base-64 PNG maps returned by the Python service:
 *   beforeMap, afterMap, changeMap, transitionMap, confidenceMap
 */

import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Map, Layers, Activity, ArrowLeftRight, Gauge } from "lucide-react";

const TABS = [
  { key: "beforeMap",     label: "Before",      icon: Map,          color: "#A1A1AA" },
  { key: "afterMap",      label: "After",       icon: Map,          color: "#A1A1AA" },
  { key: "changeMap",     label: "Change",      icon: ArrowLeftRight, color: "#EF4444" },
  { key: "transitionMap", label: "Transition",  icon: Layers,       color: "#F97316" },
  { key: "confidenceMap", label: "Confidence",  icon: Gauge,        color: "#A78BFA" },
];

const MAP_LEGENDS = {
  beforeMap:     null,
  afterMap:      null,
  changeMap: [
    { color: "#EF4444", label: "Changed pixel" },
    { color: "#1e1e28", label: "No change" },
  ],
  transitionMap: [
    { color: "#dc3232", label: "Trees → Built" },
    { color: "#FF8C00", label: "Crops → Built" },
    { color: "#A000C8", label: "Water → Built" },
    { color: "#C86400", label: "Bare → Built" },
    { color: "#0078DC", label: "→ Water" },
    { color: "#A0A0A0", label: "Other" },
  ],
  confidenceMap: [
    { color: "#111", label: "Low confidence" },
    { color: "#888", label: "Medium" },
    { color: "#FFF", label: "High confidence" },
  ],
};

export default function MapViewer({ maps, yearStart, yearEnd }) {
  const [active, setActive] = useState("changeMap");

  if (!maps) return null;

  const tabLabels = {
    beforeMap: `Before (${yearStart})`,
    afterMap:  `After (${yearEnd})`,
    changeMap: "Change Mask",
    transitionMap: "Transitions",
    confidenceMap: "Confidence",
  };

  const legend = MAP_LEGENDS[active];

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

            {/* Legend overlay */}
            {legend && (
              <div
                className="absolute bottom-3 left-3 rounded-xl px-3 py-2 flex flex-col gap-1.5"
                style={{
                  background: "rgba(5,5,5,0.75)",
                  border: "1px solid rgba(255,255,255,0.1)",
                  backdropFilter: "blur(8px)",
                }}
              >
                {legend.map(({ color, label }) => (
                  <div
                    key={label}
                    className="flex items-center gap-2 text-xs text-white"
                    style={{ fontFamily: "Inter, sans-serif" }}
                  >
                    <span
                      className="w-3 h-3 rounded-sm shrink-0"
                      style={{ background: color, border: "1px solid rgba(255,255,255,0.2)" }}
                    />
                    {label}
                  </div>
                ))}
              </div>
            )}
          </motion.div>
        </AnimatePresence>
      </div>
    </motion.div>
  );
}