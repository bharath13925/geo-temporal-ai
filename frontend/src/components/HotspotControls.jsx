/**
 * HotspotControls.jsx
 * ======================
 * "Hotspot Type" + "Transition" controls for the Change Hotspots section
 * (Section O's recommended layout — two INDEPENDENT dropdowns, not one
 * merged list). Both are the custom dark Dropdown component (see
 * components/ui/Dropdown.jsx) — no native <select>, so no white popup.
 *
 * Purely presentational: selecting anything here only updates local
 * React state in the parent page via the passed callbacks — it never
 * calls the API, so it can never trigger inference (Section AE/13).
 *
 * The existing Confidence filter (ConfidenceFilter.jsx) is rendered
 * separately by the parent, unchanged — per the instruction not to touch
 * confidence classification/thresholds.
 */

import { useState } from "react";
import { Layers, Info, ArrowRightLeft } from "lucide-react";
import Dropdown from "./ui/Dropdown";
import { getTransitionColor } from "../utils/transitionColors";
import {
  HOTSPOT_MODE, HOTSPOT_MODE_OPTIONS, getTransitionFilterOptions, POLICY_SENSITIVE_TOOLTIP,
} from "../utils/hotspotFilters";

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
 *   used only to build the dynamic transition-dropdown options.
 * @param {object} [result] - full result, used only to color-match the
 *   Transition dropdown's swatches to the map/legend/table.
 * @param {string} hotspotMode - one of HOTSPOT_MODE
 * @param {(v:string)=>void} onHotspotModeChange
 * @param {string} hotspotTransition - a transition label, or "all"
 * @param {(v:string)=>void} onHotspotTransitionChange
 */
export default function HotspotControls({
  hotspots = [], result = null,
  hotspotMode, onHotspotModeChange,
  hotspotTransition, onHotspotTransitionChange,
}) {
  const transitionOptions = getTransitionFilterOptions(hotspots).map((o) => ({
    ...o,
    color: o.value === "all" ? undefined : getTransitionColor(result, o.value),
  }));

  return (
    <div className="flex flex-wrap items-center gap-4">
      {/* Hotspot Type */}
      <div className="flex items-center gap-2">
        <span className="flex items-center gap-1.5 text-xs text-[#A1A1AA]" style={{ fontFamily: "Inter, sans-serif" }}>
          <Layers size={12} /> Hotspot Type:
        </span>
        <Dropdown
          value={hotspotMode}
          onChange={onHotspotModeChange}
          options={HOTSPOT_MODE_OPTIONS}
          ariaLabel="Hotspot type"
        />
        {hotspotMode === HOTSPOT_MODE.POLICY_SENSITIVE && <PolicySensitiveTooltip />}
      </div>

      {/* Transition */}
      {transitionOptions.length > 1 && (
        <div className="flex items-center gap-2">
          <span className="flex items-center gap-1.5 text-xs text-[#A1A1AA]" style={{ fontFamily: "Inter, sans-serif" }}>
            <ArrowRightLeft size={12} /> Transition:
          </span>
          <Dropdown
            value={hotspotTransition}
            onChange={onHotspotTransitionChange}
            options={transitionOptions}
            ariaLabel="Hotspot transition filter"
          />
        </div>
      )}
    </div>
  );
}