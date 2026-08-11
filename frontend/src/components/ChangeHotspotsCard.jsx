/**
 * ChangeHotspotsCard.jsx
 * =========================
 * Displays the top changed regions returned by predict.py's
 * `change_hotspots` field (connected-component analysis, sorted by area
 * descending). Each hotspot shows its dominant transition, area,
 * confidence, and centroid coordinates.
 *
 * FIX: each row's transition text now has a small color dot matching the
 * exact same deterministic color shown on the Transition Map/legend/
 * table (getTransitionColor) — an optional new `result` prop; omitting
 * it just hides the dot, so this stays backwards compatible with any
 * existing caller.
 */

import { motion } from "framer-motion";
import { MapPin, Flame, ArrowRight, Crosshair } from "lucide-react";
import { getTransitionColor } from "../utils/transitionColors";

function HotspotRow({ hotspot, rank, delay, onSelect, isSelected, result }) {
  const { transition, area_ha, confidence, lat, lon } = hotspot;
  const confColor = confidence >= 80 ? "#4ade80" : confidence >= 60 ? "#facc15" : "#f87171";
  const clickable = lat != null && lon != null && !!onSelect;
  const transitionColor = getTransitionColor(result, transition, hotspot.from_class, hotspot.to_class);

  return (
    <motion.div
      initial={{ opacity: 0, x: -14 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ duration: 0.35, delay }}
      whileHover={{ x: 3, backgroundColor: "rgba(255,255,255,0.035)" }}
      onClick={() => clickable && onSelect(hotspot)}
      role={clickable ? "button" : undefined}
      tabIndex={clickable ? 0 : undefined}
      onKeyDown={(e) => { if (clickable && e.key === "Enter") onSelect(hotspot); }}
      className={clickable ? "flex items-center gap-3 p-3.5 rounded-2xl cursor-pointer" : "flex items-center gap-3 p-3.5 rounded-2xl cursor-default"}
      style={{
        background: isSelected ? "rgba(239,68,68,0.08)" : "rgba(255,255,255,0.02)",
        border: isSelected ? "1px solid rgba(239,68,68,0.35)" : "1px solid rgba(255,255,255,0.06)",
      }}
    >
      <span
        className="w-7 h-7 rounded-lg flex items-center justify-center text-xs font-bold shrink-0"
        style={{
          background: rank === 0 ? "rgba(239,68,68,0.15)" : "rgba(255,255,255,0.06)",
          color: rank === 0 ? "#f87171" : "#777",
          fontFamily: "Inter, sans-serif",
        }}
      >
        {rank + 1}
      </span>

      <div className="flex-1 min-w-0">
        <p className="flex items-center gap-1.5 text-sm font-medium text-white truncate" style={{ fontFamily: "Inter, sans-serif" }}>
          <span
            className="w-2 h-2 rounded-sm shrink-0"
            style={{ background: transitionColor, border: "1px solid rgba(255,255,255,0.25)" }}
            aria-hidden="true"
          />
          {transition || "Mixed / Unclassified"}
          {hotspot.is_policy_sensitive && (
            <span
              className="ml-1 shrink-0 px-1.5 py-0.5 rounded-full text-[9px] font-bold tracking-wide"
              style={{
                background: "rgba(249,115,22,0.15)",
                border: "1px solid rgba(249,115,22,0.35)",
                color: "#fb923c",
                fontFamily: "Inter, sans-serif",
              }}
              title="Land-cover conversion that may warrant additional investigation — not a determination of legal status"
            >
              POLICY-SENSITIVE
            </span>
          )}
        </p>
        <div className="flex items-center gap-3 mt-1 flex-wrap">
          {lat != null && lon != null && (
            <span className="flex items-center gap-1 text-xs text-[#777]" style={{ fontFamily: "Inter, sans-serif" }}>
              <MapPin size={10} />
              {Math.abs(lat).toFixed(4)}°{lat >= 0 ? "N" : "S"}, {Math.abs(lon).toFixed(4)}°{lon >= 0 ? "E" : "W"}
            </span>
          )}
        </div>
      </div>

      <div className="text-right shrink-0 flex items-center gap-2">
        <div>
          <p className="text-sm font-bold text-white" style={{ fontFamily: "Poppins, sans-serif" }}>
            {area_ha?.toFixed(2)} ha
          </p>
          <p className="text-xs font-medium" style={{ fontFamily: "Inter, sans-serif", color: confColor }}>
            {confidence?.toFixed(1)}% conf.
          </p>
        </div>
        {clickable && <Crosshair size={13} className={isSelected ? "text-red-400" : "text-[#444]"} />}
      </div>
    </motion.div>
  );
}

/**
 * @param {object[]} hotspots - already-filtered list (e.g. by ConfidenceFilter,
 *   Prompt 7) — this component just renders whatever it's given.
 * @param {(hotspot:object) => void} [onSelect] - Prompt 5: called when a row
 *   is clicked; wire this to setFocusHotspot in the parent page so
 *   InteractiveMapViewer flies to it.
 * @param {object} [selectedHotspot] - currently focused hotspot, for the
 *   highlighted-row style.
 * @param {object} [result] - full result object, used only to color-match
 *   each hotspot's transition dot to the Transition Map (optional).
 */
export default function ChangeHotspotsCard({ hotspots = [], onSelect, selectedHotspot, result = null }) {
  if (!hotspots.length) return null;

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5 }}
      className="rounded-3xl p-6 sm:p-8"
      style={{
        background: "rgba(255,255,255,0.025)",
        border: "1px solid rgba(255,255,255,0.08)",
        backdropFilter: "blur(20px)",
      }}
    >
      <div className="flex items-center gap-3 mb-5">
        <motion.div
          className="w-9 h-9 rounded-xl flex items-center justify-center"
          style={{ background: "rgba(239,68,68,0.12)", border: "1px solid rgba(239,68,68,0.2)" }}
          whileHover={{ scale: 1.1, rotate: 8 }}
        >
          <Flame size={16} className="text-red-400" />
        </motion.div>
        <div>
          <h3 className="text-sm font-semibold text-white" style={{ fontFamily: "Poppins, sans-serif" }}>
            Top Change Hotspots
          </h3>
          <p className="text-xs text-[#A1A1AA]" style={{ fontFamily: "Inter, sans-serif" }}>
            Largest distinct changed regions, ranked by area
          </p>
        </div>
      </div>

      <div className="flex flex-col gap-2">
        {hotspots.map((h, i) => (
          <HotspotRow
            key={i}
            hotspot={h}
            rank={i}
            delay={0.04 * i}
            onSelect={onSelect}
            isSelected={selectedHotspot === h || (selectedHotspot && selectedHotspot.lat === h.lat && selectedHotspot.lon === h.lon)}
            result={result}
          />
        ))}
      </div>
    </motion.div>
  );
}