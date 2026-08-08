/**
 * ConfidenceFilter.jsx
 * =======================
 * Prompt 7 — Confidence filter (High / Medium / Low), purely client-side,
 * no re-inference.
 *
 * SCOPE NOTE (being upfront rather than faking it): your backend's
 * changeMap / transitionMap / confidenceMap are already-flattened PNG
 * images — predict.py doesn't send per-pixel confidence values to the
 * frontend, only a scene-level mean_confidence and a per-HOTSPOT
 * confidence (from change_hotspots, which IS per-region data). So this
 * filter can genuinely, correctly filter:
 *   - the Change Hotspots list/count
 *   - hotspot-derived stats (total filtered area, avg confidence)
 * It CANNOT re-color the raster PNG maps pixel-by-pixel client-side —
 * doing that convincingly would need predict.py to additionally return
 * a raw per-pixel confidence array (or a set of pre-rendered tier masks),
 * which is a real backend change if you want it. Flagging that rather
 * than shipping a filter that silently does nothing to the map images.
 */

import { motion } from "framer-motion";
import { Gauge } from "lucide-react";

export const CONFIDENCE_TIERS = {
  all:    { label: "All",    test: () => true,          color: "#A1A1AA" },
  high:   { label: "High",   test: (c) => c >= 80,       color: "#4ade80" },
  medium: { label: "Medium", test: (c) => c >= 60 && c < 80, color: "#facc15" },
  low:    { label: "Low",    test: (c) => c < 60,        color: "#f87171" },
};

export function filterHotspotsByConfidence(hotspots = [], tier = "all") {
  const test = CONFIDENCE_TIERS[tier]?.test ?? (() => true);
  return hotspots.filter((h) => test(h.confidence ?? 0));
}

export default function ConfidenceFilter({ value, onChange, counts }) {
  return (
    <div className="flex items-center gap-2 flex-wrap">
      <span className="flex items-center gap-1.5 text-xs text-[#A1A1AA] mr-1" style={{ fontFamily: "Inter, sans-serif" }}>
        <Gauge size={12} /> Confidence:
      </span>
      {Object.entries(CONFIDENCE_TIERS).map(([key, tier]) => {
        const active = value === key;
        return (
          <motion.button
            key={key}
            onClick={() => onChange(key)}
            whileHover={{ scale: 1.04 }}
            whileTap={{ scale: 0.96 }}
            className="px-3 py-1.5 rounded-full text-xs font-medium cursor-pointer transition-colors"
            style={{
              fontFamily: "Inter, sans-serif",
              background: active ? `${tier.color}18` : "rgba(255,255,255,0.03)",
              border: active ? `1px solid ${tier.color}50` : "1px solid rgba(255,255,255,0.08)",
              color: active ? tier.color : "#A1A1AA",
            }}
          >
            {tier.label}
            {counts?.[key] != null && <span className="ml-1.5 opacity-70">({counts[key]})</span>}
          </motion.button>
        );
      })}
    </div>
  );
}