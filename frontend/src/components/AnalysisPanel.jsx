/**
 * AnalysisPanel.jsx  —  Chunk 5 + 6  (UI/UX overhaul)
 * =======================================================
 * Renders the year-pair selector and triggers POST /api/ml/analyze.
 *
 * FIXES vs previous version:
 *   - The year dropdown used `overflow-hidden` with no max-height/scroll,
 *     so years past the first few (2017-2020) were effectively unreachable
 *     — 2024 and 2025 could never be selected. Replaced with a full year
 *     GRID that shows all 9 years (2017-2025) at once, nothing hidden,
 *     nothing to scroll.
 *   - Removed the dropdown's fragile z-index stacking entirely by not
 *     using a floating/absolute dropdown at all.
 *
 * UI/UX additions:
 *   - Year grid with staggered entrance, hover lift, active glow ring
 *   - Animated "swap years" affordance, live year-span readout
 *   - Multi-stage loading sequence with an orbiting satellite, animated
 *     scan-line, and rotating status copy — designed to make the long
 *     wait feel active and informative instead of a frozen spinner
 */

import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Calendar, Play, Loader2, AlertCircle, CheckCircle2,
  Satellite, ArrowLeftRight, Sparkles, Radar,
} from "lucide-react";
import { analyzeYears, getAvailableYears } from "../config/api";

const DEFAULT_YEARS = [2017,2018,2019,2020,2021,2022,2023,2024,2025];

// ── Year grid picker — shows ALL years at once, nothing ever hidden ─────────
function YearGrid({ label, value, onChange, years, exclude, accent = "#EF4444" }) {
  return (
    <div>
      <label
        className="block text-xs font-semibold tracking-widest uppercase mb-3"
        style={{ fontFamily: "Inter, sans-serif", color: "#A1A1AA" }}
      >
        {label}
      </label>
      <div className="grid grid-cols-3 sm:grid-cols-5 gap-2" role="listbox" aria-label={label}>
        {years.map((y, i) => {
          const disabled = y === exclude;
          const selected = y === value;
          return (
            <motion.button
              key={y}
              type="button"
              role="option"
              aria-selected={selected}
              aria-disabled={disabled}
              disabled={disabled}
              onClick={() => !disabled && onChange(y)}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: disabled ? 0.3 : 1, y: 0 }}
              transition={{ duration: 0.3, delay: i * 0.035 }}
              whileHover={!disabled ? { scale: 1.08, y: -3 } : {}}
              whileTap={!disabled ? { scale: 0.95 } : {}}
              className="relative py-2.5 rounded-xl text-sm font-semibold focus:outline-none focus-visible:ring-2 disabled:cursor-not-allowed cursor-pointer"
              style={{
                fontFamily: "Inter, sans-serif",
                color: selected ? "#fff" : disabled ? "#444" : "#D4D4D8",
                background: selected
                  ? `linear-gradient(135deg, ${accent}, #F97316)`
                  : "rgba(255,255,255,0.04)",
                border: selected
                  ? `1px solid ${accent}`
                  : "1px solid rgba(255,255,255,0.08)",
                boxShadow: selected ? `0 6px 20px ${accent}40` : "none",
              }}
            >
              {selected && (
                <motion.div
                  layoutId={`year-glow-${label}`}
                  className="absolute inset-0 rounded-xl"
                  style={{ boxShadow: `0 0 0 2px ${accent}, 0 0 24px ${accent}50` }}
                  transition={{ type: "spring", stiffness: 400, damping: 30 }}
                />
              )}
              <span className="relative">{y}</span>
            </motion.button>
          );
        })}
      </div>
    </div>
  );
}

// ── Orbiting-satellite loader — keeps the long wait visually engaging ──────
function SatelliteLoader({ progress }) {
  const angle = (progress / 100) * 360;
  return (
    <div className="relative w-24 h-24 mx-auto mb-5">
      {/* Orbit ring */}
      <motion.div
        className="absolute inset-0 rounded-full"
        style={{ border: "1px dashed rgba(239,68,68,0.3)" }}
        animate={{ rotate: 360 }}
        transition={{ duration: 8, repeat: Infinity, ease: "linear" }}
      />
      {/* Pulsing core (the "planet") */}
      <motion.div
        className="absolute inset-0 m-auto w-8 h-8 rounded-full"
        style={{ background: "radial-gradient(circle, #F97316, #EF4444)" }}
        animate={{ scale: [1, 1.12, 1], opacity: [0.85, 1, 0.85] }}
        transition={{ duration: 1.6, repeat: Infinity, ease: "easeInOut" }}
      />
      {/* Orbiting satellite dot, position driven by actual progress */}
      <motion.div
        className="absolute w-4 h-4 rounded-full flex items-center justify-center"
        style={{
          top: "50%",
          left: "50%",
          background: "#fff",
          boxShadow: "0 0 12px rgba(239,68,68,0.9)",
        }}
        animate={{
          x: 44 * Math.cos((angle - 90) * (Math.PI / 180)),
          y: 44 * Math.sin((angle - 90) * (Math.PI / 180)),
        }}
        transition={{ type: "spring", stiffness: 60, damping: 14 }}
      >
        <Satellite size={9} className="text-red-500" />
      </motion.div>
      {/* Scan sweep */}
      <motion.div
        className="absolute inset-0 rounded-full"
        style={{
          background: "conic-gradient(from 0deg, transparent, rgba(239,68,68,0.18), transparent 30%)",
        }}
        animate={{ rotate: 360 }}
        transition={{ duration: 2.2, repeat: Infinity, ease: "linear" }}
      />
    </div>
  );
}

export default function AnalysisPanel({ onResult }) {
  const [years,       setYears]       = useState(DEFAULT_YEARS);
  const [startYear,   setStartYear]   = useState(null);
  const [endYear,     setEndYear]     = useState(null);
  const [status,      setStatus]      = useState("idle"); // idle|loading|done|error
  const [error,       setError]       = useState("");
  const [progress,    setProgress]    = useState(0);
  const [stepIndex,   setStepIndex]   = useState(0);

  // Load available years from API
  useEffect(() => {
    getAvailableYears()
      .then(r => { if (r.data?.years?.length) setYears(r.data.years); })
      .catch(() => {});   // silently use defaults
  }, []);

  const loadingSteps = [
    "Loading satellite imagery …",
    "Running Siamese CNN classification …",
    "Running U-Net change detection …",
    "Verifying with NDVI / NDBI spectral indices …",
    "Computing semantic transitions …",
    "Applying spatial refinement …",
    "Calculating fuzzy confidence …",
    "Generating visualization maps …",
  ];

  // Simulate progress bar during long inference
  useEffect(() => {
    if (status !== "loading") { setProgress(0); setStepIndex(0); return; }
    setProgress(4);
    const steps = [
      [600,   12], [1800,  24], [4000,  36], [8000,  48],
      [14000, 60], [24000, 72], [40000, 84], [65000, 93],
    ];
    const timers = steps.map(([ms, pct], i) =>
      setTimeout(() => { setProgress(pct); setStepIndex(i); }, ms)
    );
    return () => timers.forEach(clearTimeout);
  }, [status]);

  const handleSwap = () => {
    const a = startYear, b = endYear;
    setStartYear(b);
    setEndYear(a);
  };

  const handleAnalyze = async () => {
    if (!startYear || !endYear) {
      setError("Please select both a start year and an end year.");
      return;
    }
    setError("");
    setStatus("loading");
    try {
      const { data } = await analyzeYears(startYear, endYear);
      if (!data.success) throw new Error(data.message || "Analysis failed.");
      setProgress(100);
      setTimeout(() => { setStatus("done"); onResult(data.result); }, 400);
    } catch (err) {
      setError(err.response?.data?.message || err.message || "Analysis failed.");
      setStatus("error");
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 24 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5 }}
      className="rounded-3xl p-6 sm:p-8 relative overflow-hidden"
      style={{
        background: "rgba(255,255,255,0.025)",
        border: "1px solid rgba(255,255,255,0.08)",
        backdropFilter: "blur(20px)",
      }}
    >
      {/* Corner gradient */}
      <div
        className="absolute inset-0 rounded-3xl pointer-events-none"
        style={{ background: "linear-gradient(135deg, rgba(239,68,68,0.04) 0%, transparent 60%)" }}
        aria-hidden="true"
      />

      <div className="relative">
        {/* Header */}
        <div className="flex items-center gap-3 mb-6">
          <motion.div
            className="w-10 h-10 rounded-xl flex items-center justify-center"
            style={{ background: "rgba(239,68,68,0.12)", border: "1px solid rgba(239,68,68,0.2)" }}
            whileHover={{ rotate: 12, scale: 1.08 }}
            transition={{ type: "spring", stiffness: 300 }}
          >
            <Satellite size={18} className="text-red-400" />
          </motion.div>
          <div>
            <h2 className="text-base font-semibold text-white" style={{ fontFamily: "Poppins, sans-serif" }}>
              Change Detection Analysis
            </h2>
            <p className="text-xs text-[#A1A1AA]" style={{ fontFamily: "Inter, sans-serif" }}>
              Select a year pair to analyse land-use change
            </p>
          </div>
        </div>

        {/* Year grids — ALL years always visible, no clipping, no scrolling */}
        <div className="relative flex flex-col gap-5 mb-6">
          <YearGrid
            label="Start Year"
            value={startYear}
            onChange={setStartYear}
            years={years}
            exclude={endYear}
            accent="#EF4444"
          />

          {/* Swap affordance */}
          <div className="flex items-center justify-center -my-1">
            <motion.button
              type="button"
              onClick={handleSwap}
              disabled={!startYear || !endYear}
              whileHover={{ rotate: 180, scale: 1.1 }}
              whileTap={{ scale: 0.9 }}
              transition={{ type: "spring", stiffness: 300, damping: 18 }}
              className="w-8 h-8 rounded-full flex items-center justify-center cursor-pointer disabled:cursor-not-allowed disabled:opacity-30 focus:outline-none focus-visible:ring-2 focus-visible:ring-red-500"
              style={{ background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.1)" }}
              aria-label="Swap start and end year"
            >
              <ArrowLeftRight size={13} className="text-[#A1A1AA]" />
            </motion.button>
          </div>

          <YearGrid
            label="End Year"
            value={endYear}
            onChange={setEndYear}
            years={years}
            exclude={startYear}
            accent="#F97316"
          />
        </div>

        {/* Year span info */}
        <AnimatePresence>
          {startYear && endYear && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              className="flex items-center justify-center gap-2 mb-5 overflow-hidden"
            >
              <Sparkles size={12} className="text-orange-400" />
              <p className="text-xs text-[#A1A1AA]" style={{ fontFamily: "Inter, sans-serif" }}>
                Analysing a{" "}
                <span className="text-white font-medium">{Math.abs(endYear - startYear)}-year</span>{" "}
                span · {startYear} → {endYear}
              </p>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Error */}
        <AnimatePresence>
          {(status === "error" || error) && (
            <motion.div
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              className="flex items-start gap-2.5 px-4 py-3 rounded-xl text-sm mb-4"
              style={{
                background: "rgba(239,68,68,0.08)",
                border: "1px solid rgba(239,68,68,0.2)",
                color: "#fca5a5",
              }}
              role="alert"
            >
              <AlertCircle size={15} className="shrink-0 mt-0.5" />
              <span style={{ fontFamily: "Inter, sans-serif" }}>{error}</span>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Loading sequence — orbiting satellite + progress + rotating copy */}
        <AnimatePresence>
          {status === "loading" && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              className="mb-5 overflow-hidden"
            >
              <div
                className="rounded-2xl p-6"
                style={{ background: "rgba(0,0,0,0.25)", border: "1px solid rgba(255,255,255,0.06)" }}
              >
                <SatelliteLoader progress={progress} />

                <div
                  className="w-full h-1.5 rounded-full mb-3 overflow-hidden"
                  style={{ background: "rgba(255,255,255,0.07)" }}
                >
                  <motion.div
                    className="h-full rounded-full relative overflow-hidden"
                    style={{ background: "linear-gradient(90deg, #EF4444, #F97316)" }}
                    animate={{ width: `${progress}%` }}
                    transition={{ duration: 0.8, ease: "easeOut" }}
                  >
                    <motion.div
                      className="absolute inset-0"
                      style={{ background: "linear-gradient(90deg, transparent, rgba(255,255,255,0.5), transparent)" }}
                      animate={{ x: ["-100%", "200%"] }}
                      transition={{ duration: 1.4, repeat: Infinity, ease: "linear" }}
                    />
                  </motion.div>
                </div>

                <AnimatePresence mode="wait">
                  <motion.p
                    key={stepIndex}
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={{ duration: 0.3 }}
                    className="text-xs text-[#A1A1AA] text-center flex items-center justify-center gap-1.5"
                    style={{ fontFamily: "Inter, sans-serif" }}
                  >
                    <Radar size={11} className="text-red-400 animate-pulse" />
                    {loadingSteps[Math.min(stepIndex, loadingSteps.length - 1)]}
                    <span className="text-[#555] ml-1">· {progress}%</span>
                  </motion.p>
                </AnimatePresence>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Analyze button */}
        <motion.button
          onClick={handleAnalyze}
          disabled={status === "loading"}
          whileHover={status !== "loading" ? { scale: 1.015 } : {}}
          whileTap={status  !== "loading" ? { scale: 0.985 } : {}}
          className="relative w-full py-4 rounded-xl text-sm font-semibold text-white overflow-hidden flex items-center justify-center gap-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-red-400 focus-visible:ring-offset-2 focus-visible:ring-offset-black disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer"
          style={{
            background: status === "done"
              ? "linear-gradient(135deg, #22c55e, #16a34a)"
              : "linear-gradient(135deg, #EF4444, #dc2626, #F97316)",
            fontFamily: "Inter, sans-serif",
            willChange: "transform",
            transition: "background 0.4s",
          }}
          aria-label="Run analysis"
        >
          {status === "idle" && (
            <><Play size={15} fill="currentColor" /> Analyze Change Detection</>
          )}
          {status === "loading" && (
            <><Loader2 size={15} className="animate-spin" /> Processing…  {progress}%</>
          )}
          {status === "done" && (
            <><CheckCircle2 size={15} /> Analysis Complete</>
          )}
          {status === "error" && (
            <><Play size={15} fill="currentColor" /> Retry Analysis</>
          )}
        </motion.button>
      </div>
    </motion.div>
  );
}