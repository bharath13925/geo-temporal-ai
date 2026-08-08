/**
 * ResultSummaryCard.jsx  —  Chunk 19 Summary Card  (Scientific-credibility upgrade)
 * =====================================================================================
 * Shows: Change Detected, Dominant Change Type, Risk Level, Severity,
 *        Spatial Confidence Score (with explanatory tooltip), Area,
 *        Top Change Location, NDVI/NDBI evidence, Urban Expansion, and the
 *        Conversion Indicator callout ("Urban Expansion Alert" — set in
 *        predict.py).
 *
 * The "Scene Centre" tile (just the image centroid, not informative) has
 * been replaced with "Top Change Location" — the centroid of the single
 * largest genuine change hotspot (result.change_hotspots[0]), since that
 * point is actually meaningful. The full ranked list still lives in
 * ChangeHotspotsCard further down the results page.
 *
 * All labels use the same honest, non-overclaiming language established in
 * predict.py — e.g. "Spatial Confidence Score" (not "Confidence").
 */

import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  TrendingUp, MapPin, Shield, Layers,
  SquareStack, CheckCircle2, Leaf, Building2,
  AlertTriangle, Gauge, Info, Flame,
} from "lucide-react";

function InfoTooltip({ text }) {
  const [open, setOpen] = useState(false);
  return (
    <span className="relative inline-flex">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        onMouseEnter={() => setOpen(true)}
        onMouseLeave={() => setOpen(false)}
        className="text-[#666] hover:text-[#A1A1AA] transition-colors cursor-pointer focus:outline-none"
        aria-label="What does this metric mean?"
      >
        <Info size={12} />
      </button>
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: 4, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 4, scale: 0.96 }}
            transition={{ duration: 0.15 }}
            className="absolute z-50 left-1/2 -translate-x-1/2 bottom-full mb-2 w-56 px-3 py-2.5 rounded-xl text-xs leading-relaxed"
            style={{
              background: "rgba(10,10,12,0.98)",
              border: "1px solid rgba(255,255,255,0.12)",
              color: "#D4D4D8",
              fontFamily: "Inter, sans-serif",
              boxShadow: "0 12px 32px rgba(0,0,0,0.5)",
            }}
          >
            {text}
            <div
              className="absolute left-1/2 -translate-x-1/2 top-full w-2 h-2 rotate-45"
              style={{ background: "rgba(10,10,12,0.98)", borderRight: "1px solid rgba(255,255,255,0.12)", borderBottom: "1px solid rgba(255,255,255,0.12)" }}
            />
          </motion.div>
        )}
      </AnimatePresence>
    </span>
  );
}

function Metric({ icon: Icon, label, value, sub, color = "#EF4444", delay = 0, tooltip }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5, delay }}
      whileHover={{ y: -3 }}
      className="relative rounded-2xl p-5 group overflow-hidden cursor-default"
      style={{
        background: "rgba(255,255,255,0.025)",
        border: "1px solid rgba(255,255,255,0.07)",
        transition: "border-color 0.3s",
      }}
    >
      <motion.div
        className="w-9 h-9 rounded-xl flex items-center justify-center mb-3"
        style={{ background: `${color}15`, border: `1px solid ${color}25` }}
        whileHover={{ scale: 1.1, rotate: 6 }}
      >
        <Icon size={17} style={{ color }} />
      </motion.div>
      <p className="flex items-center gap-1.5 text-xs text-[#A1A1AA] mb-1" style={{ fontFamily: "Inter, sans-serif" }}>
        {label}
        {tooltip && <InfoTooltip text={tooltip} />}
      </p>
      <p
        className="text-lg font-bold text-white leading-tight"
        style={{ fontFamily: "Poppins, sans-serif" }}
      >
        {value}
      </p>
      {sub && (
        <p className="text-xs text-[#555] mt-0.5" style={{ fontFamily: "Inter, sans-serif" }}>
          {sub}
        </p>
      )}
      <div
        className="absolute inset-0 rounded-2xl opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none"
        style={{ boxShadow: `0 0 30px ${color}10 inset` }}
      />
    </motion.div>
  );
}

const RISK_COLORS = { HIGH: "#EF4444", MEDIUM: "#F97316", LOW: "#4ade80" };
const SEVERITY_COLORS = {
  Minor: "#4ade80",
  Moderate: "#facc15",
  High: "#F97316",
  "Very High": "#EF4444",
};

const CONFIDENCE_TOOLTIP =
  "Confidence is computed using model confidence, neighbourhood agreement, and NDVI/NDBI verification.";

function formatLatLon(lat, lon) {
  if (lat == null || lon == null) return "N/A";
  return `${Math.abs(lat).toFixed(4)}° ${lat >= 0 ? "N" : "S"}, ${Math.abs(lon).toFixed(4)}° ${lon >= 0 ? "E" : "W"}`;
}

export default function ResultSummaryCard({ result }) {
  if (!result) return null;

  const {
    change_detected,
    top_transition,
    dominant_change_type,
    mean_confidence,
    confidence_label,
    risk_level,
    change_severity,
    area_ha,
    area_m2,
    center_lat,
    center_lon,
    change_percentage,
    year_start,
    year_end,
    ndvi_change,
    ndbi_change,
    urban_expansion,
    conversion_indicator,
    change_hotspots,
  } = result;

  // Prefer the #1 ranked genuine change hotspot (already filtered in
  // predict.py to exclude same-class non-transitions like Trees -> Trees)
  // over the generic scene-centroid coordinate.
  const topHotspot = change_hotspots?.[0] ?? null;
  const hasHotspot = topHotspot?.lat != null && topHotspot?.lon != null;

  const locationValue = hasHotspot
    ? formatLatLon(topHotspot.lat, topHotspot.lon)
    : formatLatLon(center_lat, center_lon);
  const locationSub = hasHotspot
    ? `${topHotspot.transition} · ${topHotspot.area_ha?.toFixed(1)} ha`
    : "Scene centroid (no hotspot data)";
  const locationLabel = hasHotspot ? "Top Change Location" : "Scene Centre";
  const locationIcon = hasHotspot ? Flame : MapPin;

  const riskColor = RISK_COLORS[risk_level] || "#A1A1AA";
  const severityColor = SEVERITY_COLORS[change_severity] || "#A1A1AA";

  return (
    <motion.div
      initial={{ opacity: 0, y: 30 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.6 }}
      className="rounded-3xl p-6 sm:p-8 relative overflow-hidden"
      style={{
        background: "rgba(255,255,255,0.025)",
        border: change_detected
          ? "1px solid rgba(239,68,68,0.25)"
          : "1px solid rgba(255,255,255,0.08)",
        backdropFilter: "blur(20px)",
      }}
    >
      <div
        className="absolute inset-0 rounded-3xl pointer-events-none"
        style={{
          background: change_detected
            ? "linear-gradient(135deg, rgba(239,68,68,0.05) 0%, transparent 60%)"
            : "linear-gradient(135deg, rgba(34,197,94,0.04) 0%, transparent 60%)",
        }}
      />

      <div className="relative">
        {/* Title row */}
        <div className="flex items-center justify-between mb-6 flex-wrap gap-3">
          <div>
            <p
              className="text-xs font-semibold tracking-widest uppercase text-red-400 mb-1"
              style={{ fontFamily: "Inter, sans-serif" }}
            >
              Analysis Results · {year_start} → {year_end}
            </p>
            <h3
              className="text-xl sm:text-2xl font-bold text-white"
              style={{ fontFamily: "Poppins, sans-serif" }}
            >
              {change_detected ? (dominant_change_type || "Change Detected") : "No Significant Change"}
            </h3>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            {change_detected && risk_level && (
              <motion.span
                whileHover={{ scale: 1.05 }}
                className="flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-semibold cursor-default"
                style={{
                  background: `${riskColor}18`,
                  border: `1px solid ${riskColor}40`,
                  color: riskColor,
                  fontFamily: "Inter, sans-serif",
                }}
              >
                <AlertTriangle size={12} /> {risk_level} RISK
              </motion.span>
            )}
            <motion.span
              whileHover={{ scale: 1.05 }}
              className="flex items-center gap-2 px-4 py-2 rounded-full text-sm font-medium cursor-default"
              style={
                change_detected
                  ? {
                      background: "rgba(239,68,68,0.1)",
                      border: "1px solid rgba(239,68,68,0.3)",
                      color: "#f87171",
                    }
                  : {
                      background: "rgba(34,197,94,0.1)",
                      border: "1px solid rgba(34,197,94,0.3)",
                      color: "#4ade80",
                    }
              }
            >
              {change_detected
                ? <><TrendingUp size={14} /> Changed</>
                : <><CheckCircle2 size={14} /> Stable</>}
            </motion.span>
          </div>
        </div>

        {/* Primary metric grid */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-3">
          <Metric
            icon={Layers}
            label="Dominant Transition"
            value={top_transition}
            color="#EF4444"
            delay={0.05}
          />
          <Metric
            icon={Shield}
            label={confidence_label || "Spatial Confidence Score"}
            value={`${mean_confidence}%`}
            sub={`${change_percentage?.toFixed(2)}% area changed`}
            color="#F97316"
            delay={0.10}
            tooltip={CONFIDENCE_TOOLTIP}
          />
          <Metric
            icon={SquareStack}
            label="Changed Area"
            value={`${area_ha?.toFixed(2)} ha`}
            sub={`${(area_m2 / 1_000_000).toFixed(3)} km²`}
            color="#EF4444"
            delay={0.15}
          />
          <Metric
            icon={locationIcon}
            label={locationLabel}
            value={locationValue}
            sub={locationSub}
            color="#F97316"
            delay={0.20}
          />
        </div>

        {/* Secondary metric grid — severity, NDVI/NDBI, urban expansion */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <Metric
            icon={Gauge}
            label="Change Severity"
            value={change_severity || "N/A"}
            color={severityColor}
            delay={0.22}
          />
          <Metric
            icon={Leaf}
            label="NDVI Change"
            value={`${ndvi_change > 0 ? "+" : ""}${(ndvi_change * 100).toFixed(1)}%`}
            sub={ndvi_change < 0 ? "Vegetation loss" : "Vegetation gain"}
            color="#4ade80"
            delay={0.26}
          />
          <Metric
            icon={Building2}
            label="NDBI Change"
            value={`${ndbi_change > 0 ? "+" : ""}${(ndbi_change * 100).toFixed(1)}%`}
            sub={ndbi_change > 0 ? "Built-up increase" : "Built-up decrease"}
            color="#F97316"
            delay={0.30}
          />
          <Metric
            icon={Building2}
            label="Urban Expansion"
            value={`${urban_expansion?.area_ha?.toFixed(2) ?? "0.00"} ha`}
            sub="All transitions → Built Area"
            color="#EF4444"
            delay={0.34}
          />
        </div>

        {/* Conversion indicator callout — title comes from predict.py
            (conversion_indicator.type), now reads "Urban Expansion Alert" */}
        {conversion_indicator && (
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.4 }}
            whileHover={{ scale: 1.005 }}
            className="mt-4 flex items-start gap-3 px-4 py-3.5 rounded-2xl cursor-default"
            style={{
              background: "rgba(249,115,22,0.06)",
              border: "1px solid rgba(249,115,22,0.18)",
            }}
          >
            <AlertTriangle size={16} className="text-orange-400 mt-0.5 shrink-0" />
            <div>
              <p
                className="text-sm font-semibold text-white"
                style={{ fontFamily: "Inter, sans-serif" }}
              >
                {conversion_indicator.type}
              </p>
              <p
                className="text-xs text-[#A1A1AA] mt-1 leading-relaxed"
                style={{ fontFamily: "Inter, sans-serif" }}
              >
                {conversion_indicator.description}
              </p>
            </div>
          </motion.div>
        )}
      </div>
    </motion.div>
  );
}