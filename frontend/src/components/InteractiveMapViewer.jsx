/**
 * InteractiveMapViewer.jsx
 * ============================
 * Interactive GIS viewer (React Leaflet). Zoom, pan, fullscreen, live
 * mouse coordinates, layer switch, opacity slider, legend, hotspot
 * markers with pan-to-hotspot on row click.
 *
 * FIX (Section Q — "CRITICAL ISSUE: 1606 hotspot markers"): this used to
 * render an unconditional <Marker> for every entry in
 * `result.change_hotspots` — on a busy scene that's hundreds/thousands of
 * circles burying the raster the map exists to show. Now:
 *   - a `hotspots` prop lets the parent page pass the SAME filtered set
 *     the hotspot list is currently showing (Section R — a hotspot
 *     removed by a filter disappears from the map too); if omitted, falls
 *     back to `result.change_hotspots` so this is still safe standalone.
 *   - an independent "Markers" dropdown (Off / Top 10 / Top 50 / All)
 *     caps how many of THOSE are actually drawn, defaulting to Top 10 —
 *     the map is legible out of the box, and the user opts into more.
 *   - the currently-selected hotspot (focusHotspot) gets a visually
 *     distinct marker so it's easy to spot even among 50 others.
 *
 * FIX (Section G/H/I/J — legend UX): the always-on legend box is now a
 * small "Legend" toggle button by default; opening it reveals a compact,
 * max-height, scrollable dark panel that never meaningfully covers the
 * map (see MapLegendToggle.jsx). Applies to all three map legends
 * (Transitions / Change / Confidence) via the same shared component.
 *
 * FIX (Section C/AH — dropdown): the layer tabs above the map were
 * already plain buttons (not a native <select>), so no change needed
 * there; the new Markers control below uses the shared dark Dropdown.
 *
 * FIX (base map tiles — "API KEY REQUIRED" watermark): the old tile
 * source (`{s}.basemaps.cartocdn.com/dark_all/...`) is CARTO's anonymous
 * raster endpoint, which CARTO now gates behind an account/API key for
 * new usage — that's exactly what painted "API KEY REQUIRED" across the
 * map. Swapped for Esri's World_Dark_Gray_Base canvas basemap
 * (server.arcgisonline.com), which is a genuinely public, no-signup,
 * no-key tile service and keeps the same dark aesthetic. Note Esri's tile
 * URL template is {z}/{y}/{x} (y before x) — different order than CARTO's
 * {z}/{x}/{y}, so this isn't a drop-in string swap, it's a template change.
 *
 * Backend/API: UNCHANGED. Only consumes fields the API already returns.
 */

import { useState, useMemo, useRef } from "react";
import { MapContainer, TileLayer, ImageOverlay, Marker, Popup, useMap, useMapEvents } from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { motion, AnimatePresence } from "framer-motion";
import { Map, Layers, ArrowLeftRight, Gauge, Maximize2, Minimize2, Crosshair, Flame, MapPinned } from "lucide-react";
import { approximateBounds } from "../utils/geoBounds";
import { buildTransitionLegend } from "../utils/transitionColors";
import { sortHotspotsByArea, sliceForMarkers, MARKER_LIMIT, MARKER_LIMIT_OPTIONS } from "../utils/hotspotFilters";
import Dropdown from "./ui/Dropdown";
import MapLegendToggle from "./MapLegendToggle";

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

// FIX — no-API-key-required dark basemap. Esri's "World Dark Gray Base"
// canvas is publicly served without an account/token, matching the app's
// dark UI. Its URL template uses {z}/{y}/{x} (note the order), NOT
// {z}/{x}/{y} like CARTO's endpoint used.
const BASEMAP_URL = "https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}";
const BASEMAP_ATTRIBUTION =
  '&copy; <a href="https://www.esri.com/">Esri</a> — Esri, HERE, Garmin, © OpenStreetMap contributors, and the GIS user community';

const hotspotIcon = new L.DivIcon({
  className: "",
  html: `<div style="width:16px;height:16px;border-radius:50%;background:#EF4444;border:2px solid white;box-shadow:0 0 0 3px rgba(239,68,68,0.3)"></div>`,
  iconSize: [16, 16],
  iconAnchor: [8, 8],
});

// Distinct, larger marker for whichever hotspot is currently selected
// (clicked from the list or from the map) — visible at a glance even
// among 50 other markers.
const hotspotIconSelected = new L.DivIcon({
  className: "",
  html: `<div style="width:24px;height:24px;border-radius:50%;background:#F97316;border:3px solid white;box-shadow:0 0 0 6px rgba(249,115,22,0.35);display:flex;align-items:center;justify-content:center"></div>`,
  iconSize: [24, 24],
  iconAnchor: [12, 12],
});

const TABS = [
  { key: "beforeMap",     label: "Before",      icon: Map,            color: "#A1A1AA" },
  { key: "afterMap",      label: "After",       icon: Map,            color: "#A1A1AA" },
  { key: "changeMap",     label: "Change",      icon: ArrowLeftRight, color: "#EF4444" },
  { key: "transitionMap", label: "Transitions", icon: Layers,         color: "#F97316" },
  { key: "confidenceMap", label: "Confidence",  icon: Gauge,          color: "#A78BFA" },
];

// changeMap / confidenceMap legends are fixed 2-3 tier scales defined by
// predict.py's coloring rules — genuinely static, unlike the transition
// legend which depends on which transitions actually occurred.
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

/**
 * @param {object} result - full analysis result
 * @param {object} [focusHotspot] - currently selected hotspot (flies to it, distinct marker)
 * @param {object[]} [hotspots] - the CURRENTLY FILTERED hotspot set (from
 *   the same pipeline driving the list below) — if omitted, falls back to
 *   result.change_hotspots so this still works if a caller doesn't wire
 *   filters through.
 * @param {(hotspot:object)=>void} [onSelectHotspot] - called when a
 *   marker is clicked, so clicking the MAP can also update the LIST's
 *   selection (two-way sync).
 */
export default function InteractiveMapViewer({ result, focusHotspot, hotspots, onSelectHotspot }) {
  const [active, setActive] = useState("changeMap");
  const [opacity, setOpacity] = useState(1);
  const [fullscreen, setFullscreen] = useState(false);
  const [highlightedTransition, setHighlightedTransition] = useState(null);
  const [markerLimit, setMarkerLimit] = useState(MARKER_LIMIT.TOP10);
  const containerRef = useRef(null);

  if (!result?.maps) return null;

  const { maps, center_lat, center_lon, image_size, transition_stats = [] } = result;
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

  // Section R — the SAME filtered set the hotspot list is currently
  // showing (parent passes this down); falls back to the full unfiltered
  // list if the caller didn't wire it, defensively still capped below.
  const filteredHotspots = useMemo(
    () => sortHotspotsByArea(hotspots ?? result.change_hotspots ?? []),
    [hotspots, result.change_hotspots]
  );
  const visibleMarkers = useMemo(
    () => sliceForMarkers(filteredHotspots, markerLimit),
    [filteredHotspots, markerLimit]
  );

  // Dynamic transition legend — every transition that actually occurred
  // in THIS result, colored to match the PNG exactly.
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

        <div className="ml-auto flex items-center gap-3 pb-2 flex-wrap">
          {/* Hotspot marker cap — Section Q fix */}
          <div className="flex items-center gap-1.5">
            <MapPinned size={11} className="text-[#777]" />
            <span className="text-[10px] text-[#777]" style={{ fontFamily: "Inter, sans-serif" }}>Markers</span>
            <Dropdown
              value={markerLimit}
              onChange={setMarkerLimit}
              options={MARKER_LIMIT_OPTIONS}
              ariaLabel="Hotspot marker display limit"
              minWidth={90}
              buttonClassName="py-1"
            />
          </div>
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
            url={BASEMAP_URL}
            attribution={BASEMAP_ATTRIBUTION}
          />
          <ImageOverlay url={maps[active]} bounds={bounds} opacity={opacity} />

          {/* Capped hotspot markers — see visibleMarkers above */}
          {visibleMarkers.map((h, i) => {
            const isSelected = focusHotspot && focusHotspot.lat === h.lat && focusHotspot.lon === h.lon;
            return h.lat != null && h.lon != null ? (
              <Marker
                key={i}
                position={[h.lat, h.lon]}
                icon={isSelected ? hotspotIconSelected : hotspotIcon}
                eventHandlers={onSelectHotspot ? { click: () => onSelectHotspot(h) } : undefined}
              >
                <Popup>
                  <div style={{ fontFamily: "Inter, sans-serif", fontSize: 12, minWidth: 160 }}>
                    <p style={{ fontWeight: 700, marginBottom: 4 }}>{h.transition}</p>
                    <p>Area: <b>{h.area_ha?.toFixed(2)} ha</b></p>
                    <p>Confidence: <b>{h.confidence?.toFixed(1)}%</b></p>
                    {h.is_policy_sensitive && (
                      <p style={{ color: "#fb923c", fontWeight: 700, marginTop: 4 }}>POLICY-SENSITIVE</p>
                    )}
                  </div>
                </Popup>
              </Marker>
            ) : null;
          })}

          <FlyToHotspot hotspot={focusHotspot} />
          <MouseCoords />
        </MapContainer>

        {/* Legend — collapsed by default, never covers the raster */}
        <MapLegendToggle
          legend={legend}
          title={tabLabels[active] ?? "Legend"}
          highlighted={active === "transitionMap" ? highlightedTransition : null}
          onHighlight={active === "transitionMap" ? setHighlightedTransition : undefined}
        />

        {focusHotspot && (
          <div className="absolute top-3 left-3 z-[1000] flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px]" style={{ background: "rgba(249,115,22,0.15)", border: "1px solid rgba(249,115,22,0.3)", color: "#fb923c", fontFamily: "Inter, sans-serif" }}>
            <Crosshair size={11} /> Focused on hotspot
          </div>
        )}
        {!focusHotspot && filteredHotspots.length > 0 && (
          <div className="absolute top-3 left-3 z-[1000] flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px]" style={{ background: "rgba(255,255,255,0.06)", border: "1px solid rgba(255,255,255,0.1)", color: "#A1A1AA", fontFamily: "Inter, sans-serif" }}>
            <Flame size={11} className="text-orange-400" />
            {visibleMarkers.length < filteredHotspots.length
              ? `Showing ${visibleMarkers.length} of ${filteredHotspots.length} matching hotspots`
              : `${filteredHotspots.length} hotspots — click a marker or a row below`}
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