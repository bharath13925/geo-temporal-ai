/**
 * SwipeCompareMap.jsx
 * =======================
 * Prompt 6 — Before/After swipe comparison, built on React Leaflet as
 * requested (not two separate map instances synced by hand — a single
 * <MapContainer>, so pan/zoom are synchronized by construction; there's
 * only ever one map).
 *
 * How the swipe works: the "after" image is rendered into its own
 * Leaflet pane (a real DOM layer Leaflet manages), and that pane's
 * clip-path is updated live as the user drags the divider. Since it's
 * the same map, both images always line up — dragging just reveals more
 * or less of the "after" pane over the "before" pane beneath it.
 *
 * Backend/API: UNCHANGED — reuses maps.beforeMap / maps.afterMap already
 * returned by predict.py.
 */

import { useEffect, useRef, useState, useMemo } from "react";
import { MapContainer, TileLayer, ImageOverlay, useMap } from "react-leaflet";
import "leaflet/dist/leaflet.css";
import { motion } from "framer-motion";
import { GitCompareArrows } from "lucide-react";
import { approximateBounds } from "../utils/geoBounds";

function AfterPane({ bounds, url, splitPct }) {
  const map = useMap();
  const paneRef = useRef(null);

  useEffect(() => {
    if (!map.getPane("swipeAfterPane")) {
      const pane = map.createPane("swipeAfterPane");
      pane.style.zIndex = 450; // above tile (200) and default overlay (400) panes
      paneRef.current = pane;
    } else {
      paneRef.current = map.getPane("swipeAfterPane");
    }
  }, [map]);

  useEffect(() => {
    if (paneRef.current) {
      // Reveal the "after" image from the left up to splitPct; the rest of
      // the pane (still holding the after-image DOM node) is clipped away,
      // letting the before-image pane underneath show through.
      paneRef.current.style.clipPath = `inset(0 ${100 - splitPct}% 0 0)`;
    }
  }, [splitPct]);

  return <ImageOverlay url={url} bounds={bounds} pane="swipeAfterPane" />;
}

export default function SwipeCompareMap({ result }) {
  const [splitPct, setSplitPct] = useState(50);
  const containerRef = useRef(null);
  const draggingRef = useRef(false);

  if (!result?.maps?.beforeMap || !result?.maps?.afterMap) return null;

  const bounds = useMemo(
    () => approximateBounds(result.center_lat, result.center_lon, result.image_size),
    [result.center_lat, result.center_lon, result.image_size]
  );
  if (!bounds) return null;

  const updateFromClientX = (clientX) => {
    const rect = containerRef.current.getBoundingClientRect();
    const pct = ((clientX - rect.left) / rect.width) * 100;
    setSplitPct(Math.min(Math.max(pct, 0), 100));
  };

  const handlePointerDown = (e) => {
    draggingRef.current = true;
    updateFromClientX(e.clientX ?? e.touches?.[0]?.clientX);
  };
  const handlePointerMove = (e) => {
    if (!draggingRef.current) return;
    updateFromClientX(e.clientX ?? e.touches?.[0]?.clientX);
  };
  const handlePointerUp = () => { draggingRef.current = false; };

  return (
    <motion.div
      initial={{ opacity: 0, y: 30 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.6 }}
      className="rounded-3xl overflow-hidden"
      style={{ background: "rgba(255,255,255,0.025)", border: "1px solid rgba(255,255,255,0.08)", backdropFilter: "blur(20px)" }}
    >
      <div className="flex items-center gap-3 px-6 pt-5 pb-3">
        <div className="w-9 h-9 rounded-xl flex items-center justify-center" style={{ background: "rgba(96,165,250,0.12)", border: "1px solid rgba(96,165,250,0.2)" }}>
          <GitCompareArrows size={16} className="text-blue-400" />
        </div>
        <div>
          <h3 className="text-sm font-semibold text-white" style={{ fontFamily: "Poppins, sans-serif" }}>
            Before / After Swipe
          </h3>
          <p className="text-xs text-[#A1A1AA]" style={{ fontFamily: "Inter, sans-serif" }}>
            Drag the divider — {result.year_start} on the left, {result.year_end} on the right
          </p>
        </div>
      </div>

      <div
        ref={containerRef}
        className="relative select-none"
        style={{ height: 480, cursor: "ew-resize" }}
        onMouseDown={handlePointerDown}
        onMouseMove={handlePointerMove}
        onMouseUp={handlePointerUp}
        onMouseLeave={handlePointerUp}
        onTouchStart={handlePointerDown}
        onTouchMove={handlePointerMove}
        onTouchEnd={handlePointerUp}
      >
        <MapContainer bounds={bounds} style={{ height: "100%", width: "100%", background: "#0a0a0f" }} scrollWheelZoom dragging={false} zoomControl={false} doubleClickZoom={false} touchZoom={false} boxZoom={false} keyboard={false}>
          <TileLayer url="https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png" attribution='&copy; CARTO' />
          {/* Before = base layer, always fully visible underneath */}
          <ImageOverlay url={result.maps.beforeMap} bounds={bounds} />
          {/* After = clipped pane revealed left-to-right by splitPct */}
          <AfterPane bounds={bounds} url={result.maps.afterMap} splitPct={splitPct} />
        </MapContainer>

        {/* Divider handle (visual only — the whole container is the drag surface) */}
        <div
          className="absolute top-0 bottom-0 pointer-events-none z-[1000]"
          style={{ left: `${splitPct}%`, width: 2, background: "rgba(255,255,255,0.9)", boxShadow: "0 0 12px rgba(0,0,0,0.6)" }}
        >
          <div
            className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-9 h-9 rounded-full flex items-center justify-center"
            style={{ background: "#fff", boxShadow: "0 4px 14px rgba(0,0,0,0.4)" }}
          >
            <GitCompareArrows size={15} className="text-[#050505]" />
          </div>
        </div>

        {/* Year labels */}
        <span className="absolute top-3 left-3 z-[1000] px-2.5 py-1 rounded-lg text-[11px] font-semibold text-white" style={{ background: "rgba(5,5,5,0.75)", fontFamily: "Inter, sans-serif" }}>
          {result.year_start}
        </span>
        <span className="absolute top-3 right-3 z-[1000] px-2.5 py-1 rounded-lg text-[11px] font-semibold text-white" style={{ background: "rgba(5,5,5,0.75)", fontFamily: "Inter, sans-serif" }}>
          {result.year_end}
        </span>
      </div>
    </motion.div>
  );
}