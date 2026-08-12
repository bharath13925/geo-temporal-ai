/**
 * Dashboard.jsx  —  Full integrated dashboard  (UI/UX overhaul + history wiring)
 * ===================================================================================
 * Integrates ALL chunks plus the requested professionalism upgrades:
 *   1. Model Metrics Card        -> ModelReliabilityPanel
 *   2. Transition Analysis Table -> TransitionTable (ranked table view)
 *   3. Dataset Information       -> DatasetInfoPanel
 *   4. Visual Explanation        -> ExplanationPanel (progress-bar evidence)
 *   5. Land-Use Distribution     -> ClassDistributionChart (bars + donuts)
 *   6. Class Legend               -> ClassLegend
 *   7. Download Buttons           -> DownloadPanel (real PNG/CSV/PDF export)
 *   8. Workflow Diagram           -> WorkflowDiagram (collapsible, dismissible)
 *   9. Change Hotspots            -> ChangeHotspotsCard
 *  10. Resolution Disclaimer      -> ResolutionDisclaimer
 *
 * History integration: every successful analysis is automatically saved to
 * MongoDB via POST /api/history/save (see config/api.js -> historyController.js)
 * immediately after the Python microservice returns a result. The "Analysis
 * Results" quick-link now opens the full History page.
 *
 * FIX (transition color consistency): MapViewer / TransitionTable /
 * TransitionFilter / ChangeHotspotsCard now all receive the full `result`
 * object so they can color-match transitions against the backend's
 * deterministic `result.transition_colors` (see utils/transitionColors.js)
 * — the Transition Map, its legend, the ranked table, the filter dropdown,
 * and the hotspot list can no longer disagree about what color a given
 * transition is.
 */

import { useState, useEffect } from "react";
import { useNavigate, Link } from "react-router-dom";
import { motion, AnimatePresence, LayoutGroup } from "framer-motion";
import {
  Globe2, LogOut, User, Mail, Key, Clock,
  ShieldCheck, RefreshCw, ChevronRight,
  Satellite, BarChart3, Layers, Activity, Check, AlertTriangle,
} from "lucide-react";

import { useAuth }              from "../context/AuthContext";
import { saveAnalysisHistory }  from "../config/api";
import AnimatedGrid             from "../components/AnimatedGrid";
import FloatingParticles        from "../components/FloatingParticles";
import AnalysisPanel            from "../components/AnalysisPanel";
import ResultSummaryCard        from "../components/ResultSummaryCard";
import MapViewer                from "../components/MapViewer";
import InteractiveMapViewer     from "../components/InteractiveMapViewer";
import SwipeCompareMap          from "../components/SwipeCompareMap";
import ConfidenceFilter, { filterHotspotsByConfidence, CONFIDENCE_TIERS } from "../components/ConfidenceFilter";
import TransitionFilter, { filterByTransition } from "../components/TransitionFilter";
import ExplanationPanel         from "../components/ExplanationPanel";
import TransitionTable          from "../components/TransitionTable";
import ClassDistributionChart   from "../components/ClassDistributionChart";
import VerificationPanel        from "../components/VerificationPanel";
import ModelReliabilityPanel    from "../components/ModelReliabilityPanel";
import DatasetInfoPanel         from "../components/DatasetInfoPanel";
import ClassLegend              from "../components/ClassLegend";
import DownloadPanel            from "../components/DownloadPanel";
import WorkflowDiagram          from "../components/WorkflowDiagram";
import ChangeHotspotsCard       from "../components/ChangeHotspotsCard";
import HotspotControls          from "../components/HotspotControls";
import ResolutionDisclaimer     from "../components/ResolutionDisclaimer";
import { Map as MapIcon, GitCompareArrows } from "lucide-react";
import {
  HOTSPOT_MODE, DEFAULT_PAGE_SIZE, TRANSITION_ALL,
  getFilteredHotspots, sliceForDisplay, getHotspotEmptyStateMessage, filterByModeAndTransition,
} from "../utils/hotspotFilters";

// ── Token expiry countdown ────────────────────────────────────────────────────
function useCountdown(expiryMs) {
  const [rem, setRem] = useState("");
  useEffect(() => {
    if (!expiryMs) return;
    const tick = () => {
      const d = expiryMs - Date.now();
      if (d <= 0) { setRem("Expired"); return; }
      const h = Math.floor(d / 3_600_000);
      const m = Math.floor((d % 3_600_000) / 60_000);
      const s = Math.floor((d % 60_000) / 1_000);
      setRem(`${String(h).padStart(2,"0")}:${String(m).padStart(2,"0")}:${String(s).padStart(2,"0")}`);
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [expiryMs]);
  return rem;
}

// ── Stat card ─────────────────────────────────────────────────────────────────
function StatCard({ icon: Icon, label, value, color = "#EF4444", delay = 0 }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 24 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.55, delay }}
      whileHover={{ y: -3 }}
      className="relative rounded-2xl p-5 group overflow-hidden cursor-default"
      style={{ background: "rgba(255,255,255,0.025)", border: "1px solid rgba(255,255,255,0.07)" }}
    >
      <div className="flex items-start justify-between mb-3">
        <motion.div
          className="w-10 h-10 rounded-xl flex items-center justify-center"
          style={{ background: `${color}15`, border: `1px solid ${color}25` }}
          whileHover={{ scale: 1.1, rotate: 6 }}
        >
          <Icon size={18} style={{ color }} />
        </motion.div>
      </div>
      <p className="text-xs text-[#A1A1AA] mb-1" style={{ fontFamily: "Inter, sans-serif" }}>{label}</p>
      <p className="text-sm font-semibold text-white break-all" style={{ fontFamily: "Inter, sans-serif" }}>
        {value || "—"}
      </p>
      <div
        className="absolute inset-0 rounded-2xl opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none"
        style={{ boxShadow: `0 0 30px ${color}10 inset` }}
      />
    </motion.div>
  );
}

// ── Quick link ────────────────────────────────────────────────────────────────
function QuickLink({ icon: Icon, label, desc, color, delay, onClick }) {
  return (
    <motion.button
      initial={{ opacity: 0, x: -16 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ duration: 0.5, delay }}
      whileHover={{ x: 4, scale: 1.01 }}
      whileTap={{ scale: 0.98 }}
      onClick={onClick}
      className="flex items-center gap-4 p-4 rounded-2xl group transition-colors w-full text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-red-500 cursor-pointer"
      style={{ background: "rgba(255,255,255,0.02)", border: "1px solid rgba(255,255,255,0.06)" }}
      onMouseEnter={e => {
        e.currentTarget.style.background = "rgba(255,255,255,0.04)";
        e.currentTarget.style.borderColor = `${color}25`;
      }}
      onMouseLeave={e => {
        e.currentTarget.style.background = "rgba(255,255,255,0.02)";
        e.currentTarget.style.borderColor = "rgba(255,255,255,0.06)";
      }}
    >
      <motion.div
        className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
        style={{ background: `${color}12`, border: `1px solid ${color}20` }}
        whileHover={{ rotate: 8 }}
      >
        <Icon size={16} style={{ color }} />
      </motion.div>
      <div className="flex-1 min-w-0">
        <p className="text-sm font-medium text-white" style={{ fontFamily: "Inter, sans-serif" }}>{label}</p>
        <p className="text-xs text-[#A1A1AA] mt-0.5" style={{ fontFamily: "Inter, sans-serif" }}>{desc}</p>
      </div>
      <motion.div whileHover={{ x: 3 }}>
        <ChevronRight size={15} className="text-[#555] group-hover:text-[#A1A1AA] shrink-0 transition-colors" />
      </motion.div>
    </motion.button>
  );
}

// ── History save-status pill ──────────────────────────────────────────────────
function SaveStatusPill({ status }) {
  if (status === "idle") return null;
  const config = {
    saving: { icon: RefreshCw, text: "Saving to history…", color: "#A1A1AA", spin: true },
    saved:  { icon: Check,     text: "Saved to history",   color: "#4ade80", spin: false },
    error:  { icon: AlertTriangle, text: "Could not save to history", color: "#f87171", spin: false },
  }[status];
  if (!config) return null;
  const { icon: Icon, text, color, spin } = config;

  return (
    <motion.div
      initial={{ opacity: 0, y: -8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -8 }}
      className="flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-medium"
      style={{ background: `${color}15`, border: `1px solid ${color}30`, color, fontFamily: "Inter, sans-serif" }}
    >
      <Icon size={12} className={spin ? "animate-spin" : ""} />
      {text}
    </motion.div>
  );
}

const pageVariants = {
  hidden: { opacity: 0, y: 16 },
  show:   { opacity: 1, y: 0, transition: { duration: 0.35, ease: [0.16, 1, 0.3, 1] } },
  exit:   { opacity: 0, y: -16, transition: { duration: 0.25 } },
};

// ── Main Dashboard ─────────────────────────────────────────────────────────────
export default function Dashboard() {
  const { user, logout, getTokenExpiry, refreshUserProfile, token } = useAuth();
  const navigate   = useNavigate();
  const expiry     = getTokenExpiry();
  const countdown  = useCountdown(expiry);

  const [isLoading,    setIsLoading]    = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [fetchError,   setFetchError]   = useState(null);

  // Analysis result state
  const [result,     setResult]     = useState(null);
  const [activeTab,  setActiveTab]  = useState("analyze"); // analyze | results | session
  const [saveStatus, setSaveStatus] = useState("idle");    // idle | saving | saved | error

  // Prompt 5 — hotspot the map should fly to when a hotspot row is clicked.
  const [focusHotspot, setFocusHotspot] = useState(null);
  // Prompt 7 — client-side confidence tier filter (all|high|medium|low).
  const [confidenceTier, setConfidenceTier] = useState("all");
  // Prompt 8 — client-side transition filter (e.g. "Trees → Built Area").
  const [transitionFilter, setTransitionFilter] = useState("all");
  // Change Hotspots feature — independent of transitionFilter above (which
  // still only drives the Transition Table). Two independent dropdowns:
  // Hotspot Type (mode) + Transition. "Top 10 Overall" / "All Transitions"
  // are the required defaults. None of these ever trigger a network call
  // — see utils/hotspotFilters.js.
  const [hotspotMode, setHotspotMode] = useState(HOTSPOT_MODE.TOP10);
  const [hotspotTransition, setHotspotTransition] = useState(TRANSITION_ALL);
  const [hotspotVisibleCount, setHotspotVisibleCount] = useState(DEFAULT_PAGE_SIZE);
  // Prompt 4/6 — which map view is showing.
  const [mapView, setMapView] = useState("interactive"); // interactive | swipe | classic

  // Section R — the SAME filtered (mode + transition + confidence) set
  // drives both the hotspot list below AND the map's markers, so a
  // hotspot removed by any filter disappears from both at once. Cheap
  // array ops — recomputed each render, never touches the network.
  const filteredHotspots = result
    ? getFilteredHotspots({ hotspots: result.change_hotspots || [], hotspotMode, hotspotTransition, confidenceTier })
    : [];

  const fullName  = user?.name || user?.displayName || "User";
  const expiryDate = expiry ? new Date(expiry).toLocaleString() : "N/A";
  const uid       = user?.uid || "—";
  const truncUid  = uid.length > 20 ? uid.slice(0,10) + "…" + uid.slice(-8) : uid;

  useEffect(() => {
    const load = async () => {
      if (!token) { setIsLoading(false); return; }
      try {
        await refreshUserProfile();
      } catch {}
      finally { setIsLoading(false); }
    };
    load();
  }, [token, refreshUserProfile]);

  const handleLogout = async () => {
    await logout();
    navigate("/login", { replace: true });
  };

  const handleRefresh = async () => {
    setIsRefreshing(true);
    try { await refreshUserProfile(); }
    catch (e) { setFetchError(e.message); }
    finally { setIsRefreshing(false); }
  };

  // Called when Python inference returns a result — also auto-saves to history.
  const handleAnalysisResult = async (res) => {
    setResult(res);
    setActiveTab("results");
    setFocusHotspot(null);
    setConfidenceTier("all");
    setTransitionFilter("all");
    setMapView("interactive");
    setHotspotMode(HOTSPOT_MODE.TOP10);
    setHotspotTransition(TRANSITION_ALL);
    setHotspotVisibleCount(DEFAULT_PAGE_SIZE);

    setSaveStatus("saving");
    try {
      await saveAnalysisHistory(res.year_start, res.year_end, res);
      setSaveStatus("saved");
    } catch {
      setSaveStatus("error");
    } finally {
      setTimeout(() => setSaveStatus("idle"), 4000);
    }
  };

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center" style={{ background: "#050505" }}>
        <motion.div className="text-center" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
          <motion.div
            className="w-12 h-12 rounded-full border-2 border-red-500 border-t-transparent mx-auto mb-4"
            animate={{ rotate: 360 }}
            transition={{ duration: 1, repeat: Infinity, ease: "linear" }}
          />
          <p className="text-white" style={{ fontFamily: "Inter, sans-serif" }}>Loading…</p>
        </motion.div>
      </div>
    );
  }

  const tabs = [
    { id: "analyze", label: "Analyze" },
    { id: "results", label: "Results", disabled: !result },
    { id: "session", label: "Session" },
  ];

  return (
    <div className="min-h-screen relative" style={{ background: "#050505" }}>
      <AnimatedGrid className="opacity-40" />
      <FloatingParticles />

      {/* Glow */}
      <div
        className="absolute top-0 left-1/2 -translate-x-1/2 w-[800px] h-[400px] pointer-events-none"
        style={{
          background: "radial-gradient(ellipse at top, rgba(239,68,68,0.06) 0%, transparent 70%)",
          filter: "blur(60px)",
        }}
        aria-hidden="true"
      />

      <div className="relative z-10 min-h-screen flex flex-col">
        {/* ── Top bar ────────────────────────────────────────────────────────── */}
        <header
          className="sticky top-0 z-50 backdrop-blur-xl"
          style={{ background: "rgba(5,5,5,0.85)", borderBottom: "1px solid rgba(255,255,255,0.06)" }}
        >
          <div className="max-w-7xl mx-auto px-6 py-4 flex items-center justify-between">
            <Link to="/" className="flex items-center gap-2.5 group cursor-pointer" aria-label="GeoTemporal AI home">
              <motion.div className="relative w-7 h-7" whileHover={{ rotate: 12, scale: 1.08 }}>
                <div className="absolute inset-0 rounded-lg bg-gradient-to-br from-red-500 to-orange-500" />
                <Globe2 size={14} className="absolute inset-0 m-auto text-white" />
                <div className="absolute inset-0 rounded-lg bg-gradient-to-br from-red-500 to-orange-500 blur-md opacity-40 group-hover:opacity-60 transition-opacity" />
              </motion.div>
              <span className="font-bold text-base text-white hidden sm:block" style={{ fontFamily: "Poppins, sans-serif" }}>
                Geo<span className="text-transparent bg-clip-text bg-gradient-to-r from-red-400 to-orange-400">Temporal</span>
                <span className="text-[#A1A1AA] font-light"> AI</span>
              </span>
            </Link>

            <div className="flex items-center gap-3">
              <AnimatePresence>
                <SaveStatusPill status={saveStatus} />
              </AnimatePresence>

              <Link
                to="/history"
                className="hidden sm:flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium text-[#A1A1AA] hover:text-white transition-colors cursor-pointer"
                style={{ background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.08)", fontFamily: "Inter, sans-serif" }}
              >
                <Layers size={12} /> History
              </Link>

              <motion.button
                onClick={handleRefresh}
                disabled={isRefreshing}
                whileHover={{ scale: 1.08 }}
                whileTap={{ scale: 0.92 }}
                className="p-2 rounded-xl text-[#A1A1AA] hover:text-white transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-red-500 cursor-pointer"
                style={{ background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.08)" }}
                aria-label="Refresh profile"
              >
                <RefreshCw size={14} className={isRefreshing ? "animate-spin" : ""} />
              </motion.button>
              <motion.div
                className="w-8 h-8 rounded-xl flex items-center justify-center text-xs font-bold text-white cursor-default"
                style={{ background: "linear-gradient(135deg, #EF4444, #F97316)" }}
                whileHover={{ scale: 1.1 }}
              >
                {fullName.charAt(0).toUpperCase()}
              </motion.div>
              <div className="hidden sm:block">
                <p className="text-sm font-medium text-white leading-none" style={{ fontFamily: "Inter, sans-serif" }}>
                  {fullName}
                </p>
                <p className="text-xs text-[#A1A1AA] mt-0.5" style={{ fontFamily: "Inter, sans-serif" }}>
                  {user?.role || "user"}
                </p>
              </div>
              <motion.button
                onClick={handleLogout}
                whileHover={{ scale: 1.03 }}
                whileTap={{ scale: 0.97 }}
                className="ml-2 flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-medium text-[#A1A1AA] hover:text-white transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-red-500 cursor-pointer"
                style={{ background: "rgba(239,68,68,0.08)", border: "1px solid rgba(239,68,68,0.15)" }}
              >
                <LogOut size={13} /> <span className="hidden sm:inline">Sign Out</span>
              </motion.button>
            </div>
          </div>

          {/* Tab bar — animated sliding underline */}
          <LayoutGroup>
            <div
              className="max-w-7xl mx-auto px-6 flex gap-1 pb-0"
              style={{ borderTop: "1px solid rgba(255,255,255,0.04)" }}
              role="tablist"
            >
              {tabs.map(tab => (
                <button
                  key={tab.id}
                  role="tab"
                  aria-selected={activeTab === tab.id}
                  disabled={tab.disabled}
                  onClick={() => !tab.disabled && setActiveTab(tab.id)}
                  className="relative px-4 py-2.5 text-xs font-medium transition-colors focus:outline-none disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
                  style={{
                    fontFamily: "Inter, sans-serif",
                    color: activeTab === tab.id ? "#EF4444" : "#A1A1AA",
                  }}
                >
                  {tab.label}
                  {activeTab === tab.id && (
                    <motion.div
                      layoutId="dashboard-tab-underline"
                      className="absolute bottom-0 left-0 right-0 h-[2px]"
                      style={{ background: "#EF4444" }}
                      transition={{ type: "spring", stiffness: 400, damping: 32 }}
                    />
                  )}
                </button>
              ))}
            </div>
          </LayoutGroup>
        </header>

        {/* ── Main content ───────────────────────────────────────────────────── */}
        <main className="flex-1 max-w-7xl mx-auto w-full px-6 py-10">

          {/* ── ANALYZE TAB ──────────────────────────────────────────────────── */}
          <AnimatePresence mode="wait">
            {activeTab === "analyze" && (
              <motion.div
                key="analyze"
                variants={pageVariants}
                initial="hidden"
                animate="show"
                exit="exit"
              >
                {/* Workflow diagram — shown once, dismissible */}
                <WorkflowDiagram defaultOpen={true} />

                {/* Welcome */}
                <div className="mb-8">
                  <motion.p
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    className="text-xs font-semibold tracking-widest uppercase text-red-400 mb-2"
                    style={{ fontFamily: "Inter, sans-serif" }}
                  >
                    Mission Control
                  </motion.p>
                  <h1 className="text-3xl sm:text-4xl font-bold text-white" style={{ fontFamily: "Poppins, sans-serif" }}>
                    Welcome back,{" "}
                    <span className="text-transparent bg-clip-text bg-gradient-to-r from-red-400 to-orange-400">
                      {fullName}
                    </span>
                  </h1>
                  <p className="mt-2 text-[#A1A1AA] text-sm" style={{ fontFamily: "Inter, sans-serif" }}>
                    Select a year pair below to run land-use change detection.
                  </p>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                  {/* Analysis panel (left 2 cols) */}
                  <div className="lg:col-span-2 flex flex-col gap-6">
                    <AnalysisPanel onResult={handleAnalysisResult} />
                    <ClassLegend />
                  </div>

                  {/* Quick links + dataset info (right col) */}
                  <div className="flex flex-col gap-3">
                    <p
                      className="text-xs font-semibold tracking-widest uppercase text-[#A1A1AA] mb-1"
                      style={{ fontFamily: "Inter, sans-serif" }}
                    >
                      Quick Access
                    </p>
                    <QuickLink
                      icon={Satellite}
                      label="Satellite Projects"
                      desc="Manage change-detection runs"
                      color="#EF4444"
                      delay={0}
                      onClick={() => setActiveTab("analyze")}
                    />
                    <QuickLink
                      icon={Layers}
                      label="Analysis Results"
                      desc="View past inferences"
                      color="#F97316"
                      delay={0.05}
                      onClick={() => navigate("/history")}
                    />
                    <QuickLink
                      icon={BarChart3}
                      label="Analytics"
                      desc="Temporal statistics"
                      color="#EF4444"
                      delay={0.1}
                      onClick={() => result && setActiveTab("results")}
                    />
                    <QuickLink
                      icon={Activity}
                      label="System Status"
                      desc="API health & job queue"
                      color="#F97316"
                      delay={0.15}
                      onClick={() => setActiveTab("session")}
                    />

                    <div className="mt-2">
                      <DatasetInfoPanel />
                    </div>
                  </div>
                </div>
              </motion.div>
            )}

            {/* ── RESULTS TAB ────────────────────────────────────────────────── */}
            {activeTab === "results" && result && (
              <motion.div
                key="results"
                variants={pageVariants}
                initial="hidden"
                animate="show"
                exit="exit"
                className="flex flex-col gap-6"
              >
                {/* Summary card — dominant change type, risk, severity,
                    NDVI/NDBI, urban expansion, conversion indicator,
                    confidence tooltip */}
                <ResultSummaryCard result={result} />

                {/* Prompt 4/6 — map view switcher: Interactive GIS viewer,
                    Before/After swipe, or the original static tab viewer. */}
                <div className="flex items-center gap-2 flex-wrap">
                  {[
                    { id: "interactive", label: "Interactive Map", icon: MapIcon },
                    { id: "swipe",       label: "Swipe Compare",   icon: GitCompareArrows },
                    { id: "classic",     label: "Classic Tabs",    icon: MapIcon },
                  ].map(v => (
                    <button
                      key={v.id}
                      onClick={() => setMapView(v.id)}
                      className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-medium transition-colors cursor-pointer focus:outline-none"
                      style={{
                        fontFamily: "Inter, sans-serif",
                        background: mapView === v.id ? "rgba(239,68,68,0.12)" : "rgba(255,255,255,0.03)",
                        border: mapView === v.id ? "1px solid rgba(239,68,68,0.3)" : "1px solid rgba(255,255,255,0.08)",
                        color: mapView === v.id ? "#f87171" : "#A1A1AA",
                      }}
                    >
                      <v.icon size={13} /> {v.label}
                    </button>
                  ))}
                </div>

                {mapView === "interactive" && (
                  <InteractiveMapViewer
                    result={result}
                    focusHotspot={focusHotspot}
                    hotspots={filteredHotspots}
                    onSelectHotspot={setFocusHotspot}
                  />
                )}
                {mapView === "swipe" && (
                  <SwipeCompareMap result={result} />
                )}

                {/* Transitions + class distribution */}
                <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
                  <div className="flex flex-col gap-6">
                    {mapView === "classic" && (
                      <MapViewer
                        maps={result.maps}
                        yearStart={result.year_start}
                        yearEnd={result.year_end}
                        result={result}
                      />
                    )}
                    <ClassLegend compact result={result} />
                  </div>
                  <div className="flex flex-col gap-6">
                    {/* Prompt 8 — transition filter, applied to the table below */}
                    <TransitionFilter
                      transitionStats={result.transition_stats || []}
                      value={transitionFilter}
                      onChange={setTransitionFilter}
                      result={result}
                    />
                    <TransitionTable
                      transitions={filterByTransition(result.transition_stats || [], transitionFilter)}
                      totalChanged={result.changed_pixels || 0}
                      result={result}
                    />
                    <ClassDistributionChart
                      distBefore={result.class_distribution_before}
                      distAfter={result.class_distribution_after}
                      yearStart={result.year_start}
                      yearEnd={result.year_end}
                    />
                  </div>
                </div>

                {/* Change Hotspots — "Top 10 Overall" / "Policy-Sensitive" /
                    "All Hotspots" (Hotspot Type) combined with an
                    independent "Transition" dropdown and the existing,
                    unchanged Confidence filter. All client-side slices of
                    the SAME stored analysis result (filteredHotspots,
                    computed once above and shared with the map's
                    markers). None of these controls ever call the API —
                    see utils/hotspotFilters.js. */}
                {result.change_hotspots?.length > 0 && (() => {
                  const { items, total, hasMore } = sliceForDisplay(filteredHotspots, hotspotMode, hotspotVisibleCount);
                  // Dynamic per-tier counts, scoped to the CURRENT mode +
                  // transition filter, so switching either keeps the
                  // Confidence pill counts honest (combined filtering).
                  const modeAndTransitionFiltered = filterByModeAndTransition(result.change_hotspots, hotspotMode, hotspotTransition);
                  const confidenceCounts = Object.keys(CONFIDENCE_TIERS).reduce((acc, tier) => {
                    acc[tier] = filterHotspotsByConfidence(modeAndTransitionFiltered, tier).length;
                    return acc;
                  }, {});
                  return (
                    <div className="flex flex-col gap-4">
                      <div className="flex items-center justify-between flex-wrap gap-3">
                        <HotspotControls
                          hotspots={result.change_hotspots}
                          result={result}
                          hotspotMode={hotspotMode}
                          onHotspotModeChange={(v) => {
                            setHotspotMode(v);
                            setHotspotVisibleCount(DEFAULT_PAGE_SIZE);
                          }}
                          hotspotTransition={hotspotTransition}
                          onHotspotTransitionChange={(v) => {
                            setHotspotTransition(v);
                            setHotspotVisibleCount(DEFAULT_PAGE_SIZE);
                          }}
                        />
                        <ConfidenceFilter value={confidenceTier} onChange={setConfidenceTier} counts={confidenceCounts} />
                      </div>
                      {items.length > 0 ? (
                        <>
                          <ChangeHotspotsCard
                            hotspots={items}
                            onSelect={setFocusHotspot}
                            selectedHotspot={focusHotspot}
                            result={result}
                          />
                          {hasMore && (
                            <button
                              onClick={() => setHotspotVisibleCount((c) => c + DEFAULT_PAGE_SIZE)}
                              className="self-center px-5 py-2.5 rounded-xl text-xs font-medium text-white cursor-pointer"
                              style={{ background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.1)", fontFamily: "Inter, sans-serif" }}
                            >
                              Load more ({total - items.length} remaining)
                            </button>
                          )}
                        </>
                      ) : (
                        <p className="text-sm text-[#666] text-center py-6" style={{ fontFamily: "Inter, sans-serif" }}>
                          {getHotspotEmptyStateMessage(hotspotMode, hotspotTransition, confidenceTier)}
                        </p>
                      )}
                    </div>
                  );
                })()}

                {/* Explanation — now with visual progress-bar evidence */}
                <ExplanationPanel explanations={result.explanations || []} result={result} />

                {/* NDVI/NDBI spectral verification layer + Model reliability */}
                <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
                  <VerificationPanel verification={result.verification} />
                  <ModelReliabilityPanel reliability={result.model_reliability} />
                </div>

                {/* Export results */}
                <DownloadPanel result={result} />

                {/* Resolution disclaimer */}
                <ResolutionDisclaimer />

                {/* Run another */}
                <div className="flex items-center justify-center gap-3 flex-wrap">
                  <motion.button
                    onClick={() => setActiveTab("analyze")}
                    whileHover={{ scale: 1.03 }}
                    whileTap={{ scale: 0.97 }}
                    className="px-6 py-3 rounded-xl text-sm font-medium text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-red-500 cursor-pointer"
                    style={{
                      background: "rgba(239,68,68,0.1)",
                      border: "1px solid rgba(239,68,68,0.2)",
                      fontFamily: "Inter, sans-serif",
                    }}
                  >
                    ← Run another analysis
                  </motion.button>
                  <motion.button
                    onClick={() => navigate("/history")}
                    whileHover={{ scale: 1.03 }}
                    whileTap={{ scale: 0.97 }}
                    className="px-6 py-3 rounded-xl text-sm font-medium text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-red-500 cursor-pointer"
                    style={{
                      background: "rgba(255,255,255,0.04)",
                      border: "1px solid rgba(255,255,255,0.1)",
                      fontFamily: "Inter, sans-serif",
                    }}
                  >
                    View Full History →
                  </motion.button>
                </div>
              </motion.div>
            )}

            {/* ── SESSION TAB ────────────────────────────────────────────────── */}
            {activeTab === "session" && (
              <motion.div
                key="session"
                variants={pageVariants}
                initial="hidden"
                animate="show"
                exit="exit"
              >
                {fetchError && (
                  <motion.div
                    initial={{ opacity: 0, y: -8 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="mb-6 p-4 rounded-xl"
                    style={{ background: "rgba(239,68,68,0.08)", border: "1px solid rgba(239,68,68,0.2)" }}
                  >
                    <p className="text-red-400 text-sm" style={{ fontFamily: "Inter, sans-serif" }}>
                      ⚠️ {fetchError}
                    </p>
                  </motion.div>
                )}

                <h2 className="text-xl font-bold text-white mb-6" style={{ fontFamily: "Poppins, sans-serif" }}>
                  Session Information
                </h2>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 mb-8">
                  <StatCard icon={User}    label="Full Name"        value={fullName}   color="#EF4444" delay={0.05} />
                  <StatCard icon={Mail}    label="Email"            value={user?.email} color="#F97316" delay={0.1} />
                  <StatCard icon={Key}     label="Firebase UID"     value={truncUid}   color="#EF4444" delay={0.15} />
                  <StatCard icon={Clock}   label="Session Expires"  value={countdown}  color="#F97316" delay={0.2} />
                </div>

                {/* JWT status */}
                <motion.div
                  initial={{ opacity: 0, y: 16 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.25 }}
                  className="rounded-2xl p-5"
                  style={{ background: "rgba(239,68,68,0.04)", border: "1px solid rgba(239,68,68,0.15)" }}
                >
                  <div className="flex items-center gap-2.5 mb-3">
                    <ShieldCheck size={16} className="text-red-400" />
                    <h3 className="text-sm font-semibold text-white" style={{ fontFamily: "Inter, sans-serif" }}>
                      JWT Token Status
                    </h3>
                    <span
                      className="ml-auto px-2 py-0.5 rounded-full text-xs font-medium"
                      style={{
                        background: "rgba(34,197,94,0.1)",
                        color: "#4ade80",
                        border: "1px solid rgba(34,197,94,0.2)",
                        fontFamily: "Inter, sans-serif",
                      }}
                    >
                      ● Active
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    {[
                      { label: "Role",           value: user?.role || "user" },
                      { label: "Expires At",     value: expiryDate },
                      { label: "Time Remaining", value: countdown },
                    ].map(({ label, value }) => (
                      <div key={label}>
                        <p className="text-xs text-[#A1A1AA] mb-1" style={{ fontFamily: "Inter, sans-serif" }}>
                          {label}
                        </p>
                        <p className="text-sm font-medium text-white" style={{ fontFamily: "Inter, sans-serif" }}>
                          {value}
                        </p>
                      </div>
                    ))}
                  </div>
                </motion.div>

                <div className="mt-6">
                  <ResolutionDisclaimer />
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </main>
      </div>
    </div>
  );
}