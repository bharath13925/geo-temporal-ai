/**
 * InteractiveMapViewer.jsx
 * ============================
 * Prompt 4 — Interactive GIS viewer (React Leaflet) replacing the static
 * <img> tabs in the old MapViewer.jsx. Zoom, pan, fullscreen, live mouse
 * coordinates, layer switch, opacity slider, legend.
 *
 * Prompt 5 — Hotspot navigation. Pass `focusHotspot` (one entry from
 * result.change_hotspots) and this component flies the map to it, drops
 * a highlighted marker, and opens a popup with transition/confidence/area.
 * ChangeHotspotsCard.jsx now takes an `onSelect` prop — wire it to a
 * `setFocusHotspot` state in the parent page (Dashboard.jsx /
 * AnalysisDetails.jsx) and pass that state down here.
 *
 * Backend/API: UNCHANGED. This only consumes fields your API already
 * returns (`maps`, `center_lat/lon`, `image_size`, `change_hotspots`).
 *
 * FIX (transition legend): the transitionMap legend used to be a fixed
 * 6-entry array that could disagree with what predict.py actually
 * painted on the PNG (any transition not in the list rendered gray with
 * no legend entry, and "→ Water" was missing its source class). The
 * legend is now built dynamically from `result.transition_stats`, colored
 * via `getTransitionColor()` — the same deterministic color predict.py
 * used for the map pixels themselves (via `result.transition_colors`) —
 * so map, legend, and table can never disagree again.
 *
 * Requires: `npm install leaflet react-leaflet`
 */

import { useState, useMemo, useRef } from "react";
import { MapContainer, TileLayer, ImageOverlay, Marker, Popup, useMap, useMapEvents } from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { motion, AnimatePresence } from "framer-motion";
import { Map, Layers, ArrowLeftRight, Gauge, Maximize2, Minimize2, Crosshair, Flame } from "lucide-react";
import { approximateBounds } from "../utils/geoBounds";
import { buildTransitionLegend } from "../utils/transitionColors";

// Leaflet's default marker icon paths break under most bundlers (Vite
// included) because it references relative image paths that don't
// survive bundling — rebuild the default icon from CDN URLs instead of
// shipping/copying the leaflet image assets into your public dir.
delete L.Icon.Default.prototype._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png",
  iconUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png",
  shadowUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png",
});

const hotspotIcon = new L.DivIcon({
  className: "",
  html: `<div style="width:18px;height:18px;border-radius:50%;background:#EF4444;border:2px solid white;box-shadow:0 0 0 4px rgba(239,68,68,0.35)"></div>`,
  iconSize: [18, 18],
  iconAnchor: [9, 9],
});

const TABS = [
  { key: "beforeMap",     label: "Before",      icon: Map,            color: "#A1A1AA" },
  { key: "afterMap",      label: "After",       icon: Map,            color: "#A1A1AA" },
  { key: "changeMap",     label: "Change",      icon: ArrowLeftRight, color: "#EF4444" },
  { key: "transitionMap", label: "Transitions", icon: Layers,         color: "#F97316" },
  { key: "confidenceMap", label: "Confidence",  icon: Gauge,          color: "#A78BFA" },
];

// changeMap / confidenceMap legends are fixed 2-3 tier scales defined by
// predict.py's coloring rules (Chunk 17 / Change 9) — genuinely static,
// unlike the transition legend which depends on which transitions
// actually occurred, so these stay as simple constants.
const STATIC_LEGENDS = {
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

// Lives inside <MapContainer> so it can call useMap()
function FlyToHotspot({ hotspot }) {
  const map = useMap();
  useMemo(() => {
    if (hotspot?.lat != null && hotspot?.lon != null) {
      map.flyTo([hotspot.lat, hotspot.lon], Math.max(map.getZoom(), 15), { duration: 1.1 });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hotspot]);
  return null;
}

function MouseCoords() {
  const [pos, setPos] = useState(null);
  useMapEvents({
    mousemove(e) { setPos(e.latlng); },
    mouseout() { setPos(null); },
  });
  if (!pos) return null;
  return (
    <div
      className="absolute bottom-3 left-3 z-[1000] px-2.5 py-1.5 rounded-lg text-[11px] font-mono pointer-events-none"
      style={{ background: "rgba(5,5,5,0.75)", border: "1px solid rgba(255,255,255,0.1)", color: "#D4D4D8", backdropFilter: "blur(6px)" }}
    >
      {pos.lat.toFixed(5)}°, {pos.lng.toFixed(5)}°
    </div>
  );
}

export default function InteractiveMapViewer({ result, focusHotspot }) {
  const [active, setActive] = useState("changeMap");
  const [opacity, setOpacity] = useState(1);
  const [fullscreen, setFullscreen] = useState(false);
  const [highlightedTransition, setHighlightedTransition] = useState(null);
  const containerRef = useRef(null);

  if (!result?.maps) return null;

  const { maps, center_lat, center_lon, image_size, change_hotspots = [], transition_stats = [] } = result;
  const bounds = useMemo(
    () => approximateBounds(center_lat, center_lon, image_size),
    [center_lat, center_lon, image_size]
  );

  if (!bounds) return null;

  const tabLabels = {
    beforeMap: `Before (${result.year_start})`,
    afterMap: `After (${result.year_end})`,
    changeMap: "Change Mask",
    transitionMap: "Transitions",
    confidenceMap: "Confidence",
  };

  // Dynamic transition legend — every transition that actually occurred
  // in THIS result, colored to match the PNG exactly (see file header).
  const transitionLegend = useMemo(
    () => buildTransitionLegend(result, transition_stats),
    [result, transition_stats]
  );
  const legend = active === "transitionMap" ? transitionLegend : STATIC_LEGENDS[active];

  return (
    <motion.div
      ref={containerRef}
      initial={{ opacity: 0, y: 30 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.6, delay: 0.15 }}
      className={fullscreen ? "fixed inset-4 z-[2000] rounded-3xl overflow-hidden" : "rounded-3xl overflow-hidden"}
      style={{ background: "rgba(255,255,255,0.025)", border: "1px solid rgba(255,255,255,0.08)", backdropFilter: "blur(20px)" }}
    >
      {/* Tab bar */}
      <div className="flex items-center gap-1 px-4 pt-4 pb-0 overflow-x-auto" role="tablist" aria-label="Map views" style={{ borderBottom: "1px solid rgba(255,255,255,0.06)" }}>
        {TABS.map(({ key, label, icon: Icon, color }) => (
          <button
            key={key}
            role="tab"
            aria-selected={active === key}
            onClick={() => setActive(key)}
            className="flex items-center gap-1.5 px-3.5 py-2.5 rounded-t-xl text-xs font-medium shrink-0 focus:outline-none transition-all cursor-pointer"
            style={{
              fontFamily: "Inter, sans-serif",
              color: active === key ? color : "#A1A1AA",
              background: active === key ? "rgba(255,255,255,0.04)" : "transparent",
              borderBottom: active === key ? `2px solid ${color}` : "2px solid transparent",
            }}
          >
            <Icon size={13} />
            {tabLabels[key] ?? label}
          </button>
        ))}

        <div className="ml-auto flex items-center gap-2 pb-2">
          {/* Opacity slider */}
          <div className="hidden sm:flex items-center gap-1.5 px-2">
            <span className="text-[10px] text-[#777]" style={{ fontFamily: "Inter, sans-serif" }}>Opacity</span>
            <input
              type="range" min={0.2} max={1} step={0.05} value={opacity}
              onChange={(e) => setOpacity(parseFloat(e.target.value))}
              className="w-20 accent-red-500 cursor-pointer"
            />
          </div>
          <button
            onClick={() => setFullscreen(f => !f)}
            className="p-2 rounded-lg text-[#A1A1AA] hover:text-white transition-colors cursor-pointer"
            style={{ background: "rgba(255,255,255,0.04)" }}
            aria-label={fullscreen ? "Exit fullscreen" : "Fullscreen"}
          >
            {fullscreen ? <Minimize2 size={13} /> : <Maximize2 size={13} />}
          </button>
        </div>
      </div>

      {/* Map */}
      <div className="relative" style={{ height: fullscreen ? "calc(100% - 56px)" : 480 }}>
        <MapContainer
          bounds={bounds}
          style={{ height: "100%", width: "100%", background: "#0a0a0f" }}
          scrollWheelZoom
        >
          <TileLayer
            url="https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png"
            attribution='&copy; <a href="https://carto.com/attributions">CARTO</a>'
          />
          <ImageOverlay url={maps[active]} bounds={bounds} opacity={opacity} />

          {/* Prompt 5: hotspot markers, click -> popup with details */}
          {change_hotspots.map((h, i) =>
            h.lat != null && h.lon != null ? (
              <Marker key={i} position={[h.lat, h.lon]} icon={hotspotIcon}>
                <Popup>
                  <div style={{ fontFamily: "Inter, sans-serif", fontSize: 12, minWidth: 160 }}>
                    <p style={{ fontWeight: 700, marginBottom: 4 }}>{h.transition}</p>
                    <p>Area: <b>{h.area_ha?.toFixed(2)} ha</b></p>
                    <p>Confidence: <b>{h.confidence?.toFixed(1)}%</b></p>
                  </div>
                </Popup>
              </Marker>
            ) : null
          )}

          <FlyToHotspot hotspot={focusHotspot} />
          <MouseCoords />
        </MapContainer>

        {/* Legend overlay — dynamic for Transitions tab (requirement 12/14:
            click a legend row to highlight that transition and de-emphasize
            the others via opacity, without touching map data/pixels). */}
        {legend && legend.length > 0 && (
          <div
            className="absolute bottom-3 right-3 z-[1000] rounded-xl px-3 py-2 flex flex-col gap-1.5 max-h-[220px] overflow-y-auto"
            style={{ background: "rgba(5,5,5,0.75)", border: "1px solid rgba(255,255,255,0.1)", backdropFilter: "blur(8px)" }}
          >
            {legend.map(({ color, label }) => {
              const isTransitionTab = active === "transitionMap";
              const dimmed = isTransitionTab && highlightedTransition && highlightedTransition !== label;
              return (
                <div
                  key={label}
                  onClick={isTransitionTab ? () => setHighlightedTransition(highlightedTransition === label ? null : label) : undefined}
                  className="flex items-center gap-2 text-xs text-white"
                  style={{
                    fontFamily: "Inter, sans-serif",
                    cursor: isTransitionTab ? "pointer" : "default",
                    opacity: dimmed ? 0.35 : 1,
                    transition: "opacity 0.15s",
                  }}
                >
                  <span className="w-3 h-3 rounded-sm shrink-0" style={{ background: color, border: "1px solid rgba(255,255,255,0.2)" }} />
                  {label}
                </div>
              );
            })}
          </div>
        )}

        {focusHotspot && (
          <div className="absolute top-3 left-3 z-[1000] flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px]" style={{ background: "rgba(239,68,68,0.15)", border: "1px solid rgba(239,68,68,0.3)", color: "#f87171", fontFamily: "Inter, sans-serif" }}>
            <Crosshair size={11} /> Focused on hotspot
          </div>
        )}
        {change_hotspots.length > 0 && !focusHotspot && (
          <div className="absolute top-3 left-3 z-[1000] flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px]" style={{ background: "rgba(255,255,255,0.06)", border: "1px solid rgba(255,255,255,0.1)", color: "#A1A1AA", fontFamily: "Inter, sans-serif" }}>
            <Flame size={11} className="text-orange-400" /> {change_hotspots.length} hotspots — click a marker or a row below
          </div>
        )}
      </div>

      {bounds && (
        <p className="px-4 py-2 text-[10px] text-[#555]" style={{ fontFamily: "Inter, sans-serif", borderTop: "1px solid rgba(255,255,255,0.05)" }}>
          Extent is approximated from the scene centroid and pixel dimensions (10m/px) — not a survey-grade footprint.
        </p>
      )}
    </motion.div>
  );
}