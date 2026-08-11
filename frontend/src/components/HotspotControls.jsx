/**
 * HotspotControls.jsx
 * ======================
 * "Hotspot Type" + "Ranking" controls for the Change Hotspots section
 * (Section 15's recommended layout). Purely presentational — all actual
 * filtering logic lives in utils/hotspotFilters.js. Selecting any option
 * here only updates local React state in the parent page; it never calls
 * the API, so it can never trigger inference (Section 13).
 *
 * The existing Confidence filter (ConfidenceFilter.jsx) is rendered
 * separately by the parent, unchanged, right alongside this component —
 * per the instruction not to touch existing confidence filtering.
 */

import { useState } from "react";
import { Layers, Info, ListFilter } from "lucide-react";
import { getHotspotTypeOptions, HOTSPOT_TYPE, RANKING_MODE, POLICY_SENSITIVE_TOOLTIP } from "../utils/hotspotFilters";

function PolicySensitiveTooltip() {
  const [open, setOpen] = useState(false);
  return (
    <span className="relative inline-flex">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        onMouseEnter={() => setOpen(true)}
        onMouseLeave={() => setOpen(false)}
        className="text-[#666] hover:text-[#A1A1AA] transition-colors cursor-pointer focus:outline-none"
        aria-label="What does Policy-Sensitive mean?"
      >
        <Info size={12} />
      </button>
      {open && (
        <div
          className="absolute z-50 left-1/2 -translate-x-1/2 bottom-full mb-2 w-64 px-3 py-2.5 rounded-xl text-xs leading-relaxed"
          style={{
            background: "rgba(10,10,12,0.98)",
            border: "1px solid rgba(255,255,255,0.12)",
            color: "#D4D4D8",
            fontFamily: "Inter, sans-serif",
            boxShadow: "0 12px 32px rgba(0,0,0,0.5)",
          }}
        >
          {POLICY_SENSITIVE_TOOLTIP}
          <div
            className="absolute left-1/2 -translate-x-1/2 top-full w-2 h-2 rotate-45"
            style={{ background: "rgba(10,10,12,0.98)", borderRight: "1px solid rgba(255,255,255,0.12)", borderBottom: "1px solid rgba(255,255,255,0.12)" }}
          />
        </div>
      )}
    </span>
  );
}

/**
 * @param {object[]} hotspots - result.change_hotspots (full, unfiltered) —
 *   used only to build the dynamic transition-type dropdown options.
 * @param {string} hotspotType - current HOTSPOT_TYPE value or transition label
 * @param {(v:string)=>void} onHotspotTypeChange
 * @param {string} rankingMode - RANKING_MODE.TOP10 | RANKING_MODE.ALL
 * @param {(v:string)=>void} onRankingChange
 */
export default function HotspotControls({ hotspots = [], hotspotType, onHotspotTypeChange, rankingMode, onRankingChange }) {
  const options = getHotspotTypeOptions(hotspots);
  const rankingDisabled = hotspotType === HOTSPOT_TYPE.TOP10;

  return (
    <div className="flex flex-wrap items-center gap-4">
      {/* Hotspot Type */}
      <div className="flex items-center gap-2">
        <span className="flex items-center gap-1.5 text-xs text-[#A1A1AA]" style={{ fontFamily: "Inter, sans-serif" }}>
          <Layers size={12} /> Hotspot Type:
        </span>
        <select
          value={hotspotType}
          onChange={(e) => onHotspotTypeChange(e.target.value)}
          className="text-xs rounded-lg px-3 py-1.5 text-white cursor-pointer focus:outline-none max-w-[240px]"
          style={{ background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.1)", fontFamily: "Inter, sans-serif" }}
        >
          {options.map((o) => (
            <option key={o.value} value={o.value}>{o.label}</option>
          ))}
        </select>
        {hotspotType === HOTSPOT_TYPE.POLICY_SENSITIVE && <PolicySensitiveTooltip />}
      </div>

      {/* Ranking */}
      <div className="flex items-center gap-2">
        <span className="flex items-center gap-1.5 text-xs text-[#A1A1AA]" style={{ fontFamily: "Inter, sans-serif" }}>
          <ListFilter size={12} /> Ranking:
        </span>
        <select
          value={rankingDisabled ? RANKING_MODE.TOP10 : rankingMode}
          onChange={(e) => onRankingChange(e.target.value)}
          disabled={rankingDisabled}
          title={rankingDisabled ? '"Top 10 Overall" always shows the top 10 by area' : undefined}
          className="text-xs rounded-lg px-3 py-1.5 text-white cursor-pointer focus:outline-none disabled:opacity-40 disabled:cursor-not-allowed"
          style={{ background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.1)", fontFamily: "Inter, sans-serif" }}
        >
          <option value={RANKING_MODE.TOP10}>Top 10 by Area</option>
          <option value={RANKING_MODE.ALL}>All</option>
        </select>
      </div>
    </div>
  );
}