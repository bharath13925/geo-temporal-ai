/**
 * DownloadPanel.jsx
 * ====================
 * Three real, working client-side exports — no server round-trip needed:
 *   1. Change Map        -> decodes the existing base64 PNG already in
 *                            result.maps.changeMap and triggers a download
 *   2. Transition Report  -> builds a CSV from result.transition_stats
 *   3. Analysis Summary    -> builds a one-page PDF (via jsPDF) with the
 *                            key metrics, NDVI/NDBI evidence, and top
 *                            transitions
 *
 * FIX (Change Hotspots feature): the GeoJSON export's per-hotspot
 * properties now also include `percentage` and `is_policy_sensitive` —
 * both already present on `result.change_hotspots[]` records from
 * predict.py (Change 26) — so anyone opening the exported file in QGIS/
 * a GIS tool can filter/symbolize by policy-sensitivity there too. No
 * other export logic changed.
 */

import { useState } from "react";
import { motion } from "framer-motion";
import { Download, FileImage, FileSpreadsheet, FileText, Check, Globe2, Layers3, Map as MapIcon } from "lucide-react";
import { exportGeoTiffFile, exportShapefileZip } from "../config/api";

function triggerDownload(href, filename) {
  const a = document.createElement("a");
  a.href = href;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

function downloadChangeMap(result) {
  const dataUrl = result?.maps?.changeMap;
  if (!dataUrl) return false;
  triggerDownload(dataUrl, `change-map_${result.year_start}-${result.year_end}.png`);
  return true;
}

function downloadTransitionCSV(result) {
  const rows = result?.transition_stats || [];
  if (!rows.length) return false;

  const header = ["Rank", "From Class", "To Class", "Pixel Count", "Area (ha)", "% of Changed Pixels"];
  const totalChanged = result.changed_pixels || 1;
  const lines = [header.join(",")];

  rows.forEach((t, i) => {
    const areaHa = (t.pixel_count * 100) / 10_000;
    const pct = (t.pixel_count / totalChanged) * 100;
    lines.push([
      i + 1,
      `"${t.from_name}"`,
      `"${t.to_name}"`,
      t.pixel_count,
      areaHa.toFixed(2),
      pct.toFixed(2),
    ].join(","));
  });

  const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  triggerDownload(url, `transition-report_${result.year_start}-${result.year_end}.csv`);
  URL.revokeObjectURL(url);
  return true;
}

// Prompt 9 — GeoJSON, purely client-side: result.change_hotspots already
// has lat/lon/area/confidence/transition, so there's no reason to round-
// trip this through the backend at all.
function downloadHotspotsGeoJSON(result) {
  const hotspots = result?.change_hotspots || [];
  if (!hotspots.length) return false;

  const geojson = {
    type: "FeatureCollection",
    metadata: {
      source: "GeoTemporal AI",
      year_start: result.year_start,
      year_end: result.year_end,
      generated_at: new Date().toISOString(),
    },
    features: hotspots
      .filter((h) => h.lat != null && h.lon != null)
      .map((h) => ({
        type: "Feature",
        geometry: { type: "Point", coordinates: [h.lon, h.lat] },
        properties: {
          transition: h.transition,
          area_ha: h.area_ha,
          confidence: h.confidence,
          from_class: h.from_class,
          to_class: h.to_class,
          // Change 26 — already computed by predict.py, just surfaced here.
          percentage: h.percentage,
          is_policy_sensitive: h.is_policy_sensitive,
        },
      })),
  };

  const blob = new Blob([JSON.stringify(geojson, null, 2)], { type: "application/geo+json" });
  const url = URL.createObjectURL(blob);
  triggerDownload(url, `hotspots_${result.year_start}-${result.year_end}.geojson`);
  URL.revokeObjectURL(url);
  return true;
}

// Prompt 9 — GeoTIFF, via Node -> Flask export_api.py. `layer` picks which
// of the already-rendered maps to georeference and export (defaults to
// the change mask, the most commonly-needed layer for GIS work).
async function downloadGeoTiff(result, layer = "changeMap") {
  const { data } = await exportGeoTiffFile(result, layer);
  const url = URL.createObjectURL(data);
  triggerDownload(url, `${layer}_${result.year_start}-${result.year_end}.tif`);
  URL.revokeObjectURL(url);
  return true;
}

// Prompt 9 — Shapefile (zipped .shp/.shx/.dbf/.prj) of change hotspots,
// via Node -> Flask export_api.py.
async function downloadShapefile(result) {
  const { data } = await exportShapefileZip(result);
  const url = URL.createObjectURL(data);
  triggerDownload(url, `hotspots_${result.year_start}-${result.year_end}.zip`);
  URL.revokeObjectURL(url);
  return true;
}

async function downloadSummaryPDF(result) {
  const { jsPDF } = await import("jspdf");
  const doc = new jsPDF({ unit: "pt", format: "a4" });
  const margin = 48;
  let y = margin;

  const heading = (text, size = 16) => {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(size);
    doc.setTextColor(20, 20, 20);
    doc.text(text, margin, y);
    y += size * 1.1;
  };
  const line = (label, value, size = 11) => {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(size);
    doc.setTextColor(60, 60, 60);
    doc.text(`${label}:`, margin, y);
    doc.setFont("helvetica", "bold");
    doc.setTextColor(20, 20, 20);
    doc.text(String(value), margin + 170, y);
    y += size * 1.5;
  };
  const rule = () => {
    doc.setDrawColor(220, 220, 220);
    doc.line(margin, y, 595 - margin, y);
    y += 14;
  };

  heading("GeoTemporal AI — Change Detection Report", 18);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.setTextColor(120, 120, 120);
  doc.text(`Analysis period: ${result.year_start} -> ${result.year_end}`, margin, y);
  y += 24;
  rule();

  heading("Summary", 13);
  line("Change Detected", result.change_detected ? "Yes" : "No");
  line("Dominant Change Type", result.dominant_change_type || "N/A");
  line("Risk Level", result.risk_level || "N/A");
  line("Change Severity", result.change_severity || "N/A");
  line("Spatial Confidence Score", `${result.mean_confidence}%`);
  line("Changed Area", `${result.area_ha?.toFixed(2)} ha (${(result.area_m2 / 1_000_000).toFixed(3)} km^2)`);
  line("Scene Centre", result.center_lat && result.center_lon
    ? `${result.center_lat.toFixed(4)} N, ${result.center_lon.toFixed(4)} E`
    : "N/A");
  y += 6;
  rule();

  heading("Spectral Evidence", 13);
  line("NDVI Change", `${(result.ndvi_change * 100).toFixed(1)}%`);
  line("NDBI Change", `${(result.ndbi_change * 100).toFixed(1)}%`);
  if (result.verification) {
    line("Spectrally Verified", `${result.verification.strongly_verified_pct}%`);
    line("Confidence After Verification", `${result.verification.mean_confidence_after_pct}%`);
  }
  y += 6;
  rule();

  heading("Top Land-Use Transitions", 13);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  (result.transition_stats || []).slice(0, 8).forEach((t, i) => {
    const areaHa = (t.pixel_count * 100) / 10_000;
    doc.setTextColor(60, 60, 60);
    doc.text(`${i + 1}. ${t.from_name} -> ${t.to_name}`, margin, y);
    doc.setFont("helvetica", "bold");
    doc.text(`${areaHa.toFixed(1)} ha`, 595 - margin - 50, y);
    doc.setFont("helvetica", "normal");
    y += 16;
  });

  y += 10;
  rule();
  heading("Model Reliability", 13);
  const r = result.model_reliability || {};
  if (r.siamese_val_accuracy != null) line("Siamese Validation Accuracy", `${r.siamese_val_accuracy}%`);
  if (r.unet_mean_iou != null) line("U-Net Validation IoU", `${r.unet_mean_iou}%`);
  if (r.unet_mean_f1 != null) line("U-Net Validation F1", `${r.unet_mean_f1}%`);

  doc.setFont("helvetica", "italic");
  doc.setFontSize(8);
  doc.setTextColor(150, 150, 150);
  doc.text("Generated by GeoTemporal AI · Explainable multi-temporal land-use change detection", margin, 800);

  doc.save(`analysis-summary_${result.year_start}-${result.year_end}.pdf`);
  return true;
}

function DownloadButton({ icon: Icon, label, sub, onClick, color, delay }) {
  const [state, setState] = useState("idle"); // idle | working | done | error

  const handleClick = async () => {
    setState("working");
    try {
      const ok = await onClick();
      setState(ok ? "done" : "error");
    } catch {
      setState("error");
    }
    setTimeout(() => setState("idle"), 2200);
  };

  return (
    <motion.button
      type="button"
      onClick={handleClick}
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, delay }}
      whileHover={{ y: -3, scale: 1.01 }}
      whileTap={{ scale: 0.98 }}
      className="flex items-center gap-3 p-4 rounded-2xl text-left w-full cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-red-500"
      style={{ background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.08)" }}
    >
      <div
        className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
        style={{ background: `${color}15`, border: `1px solid ${color}30` }}
      >
        {state === "done" ? (
          <Check size={16} style={{ color: "#4ade80" }} />
        ) : (
          <Icon size={16} style={{ color }} />
        )}
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-sm font-medium text-white" style={{ fontFamily: "Inter, sans-serif" }}>
          {state === "working" ? "Preparing…" : state === "done" ? "Downloaded!" : label}
        </p>
        <p className="text-xs text-[#A1A1AA] truncate" style={{ fontFamily: "Inter, sans-serif" }}>
          {sub}
        </p>
      </div>
      <Download size={14} className="text-[#555] shrink-0" />
    </motion.button>
  );
}

export default function DownloadPanel({ result }) {
  const [geoTiffLayer, setGeoTiffLayer] = useState("changeMap");

  if (!result) return null;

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
          whileHover={{ scale: 1.1, y: -2 }}
        >
          <Download size={16} className="text-red-400" />
        </motion.div>
        <div className="flex-1">
          <h3 className="text-sm font-semibold text-white" style={{ fontFamily: "Poppins, sans-serif" }}>
            Export Results
          </h3>
          <p className="text-xs text-[#A1A1AA]" style={{ fontFamily: "Inter, sans-serif" }}>
            Download maps, GIS files, data, and a full report
          </p>
        </div>

        {/* GeoTIFF layer picker — which rendered map to georeference/export */}
        <div className="hidden sm:flex items-center gap-1.5">
          <span className="text-[10px] text-[#777]" style={{ fontFamily: "Inter, sans-serif" }}>GeoTIFF layer</span>
          <select
            value={geoTiffLayer}
            onChange={(e) => setGeoTiffLayer(e.target.value)}
            className="text-xs rounded-lg px-2 py-1.5 text-white focus:outline-none cursor-pointer"
            style={{ background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.1)", fontFamily: "Inter, sans-serif" }}
          >
            <option value="changeMap">Change</option>
            <option value="transitionMap">Transitions</option>
            <option value="confidenceMap">Confidence</option>
            <option value="beforeMap">Before</option>
            <option value="afterMap">After</option>
          </select>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        <DownloadButton
          icon={FileImage}
          label="Download Change Map"
          sub="PNG image"
          color="#EF4444"
          delay={0.03}
          onClick={() => downloadChangeMap(result)}
        />
        <DownloadButton
          icon={FileSpreadsheet}
          label="Download Transition Report"
          sub="CSV spreadsheet"
          color="#F97316"
          delay={0.06}
          onClick={() => downloadTransitionCSV(result)}
        />
        <DownloadButton
          icon={FileText}
          label="Download Analysis PDF"
          sub="Full summary report"
          color="#60a5fa"
          delay={0.09}
          onClick={() => downloadSummaryPDF(result)}
        />
        <DownloadButton
          icon={Globe2}
          label="Download Hotspots GeoJSON"
          sub="For QGIS / Leaflet / web maps"
          color="#4ade80"
          delay={0.12}
          onClick={() => downloadHotspotsGeoJSON(result)}
        />
        <DownloadButton
          icon={MapIcon}
          label={`Download GeoTIFF`}
          sub={`Georeferenced · ${geoTiffLayer.replace("Map", "")}`}
          color="#A78BFA"
          delay={0.15}
          onClick={() => downloadGeoTiff(result, geoTiffLayer)}
        />
        <DownloadButton
          icon={Layers3}
          label="Download Shapefile"
          sub="Hotspots · .shp/.shx/.dbf/.prj (zipped)"
          color="#facc15"
          delay={0.18}
          onClick={() => downloadShapefile(result)}
        />
      </div>
    </motion.div>
  );
}