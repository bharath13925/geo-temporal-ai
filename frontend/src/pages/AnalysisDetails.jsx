/**
 * AnalysisDetails.jsx
 * ======================
 * Full detail view for a single saved history entry (GET /api/history/:id).
 * Renders the same rich result components used on the live Dashboard
 * results tab, fed from the stored `rawResult` snapshot rather than a
 * fresh inference call.
 *
 * FIX (transition color consistency): same change as Dashboard.jsx —
 * MapViewer / TransitionTable / TransitionFilter / ChangeHotspotsCard now
 * all receive the full `result` object so they color-match transitions
 * using the backend's deterministic `result.transition_colors` (falling
 * back to the same deterministic hash client-side for older saved
 * history entries that predate this field — see utils/transitionColors.js).
 */

import { useState, useEffect } from "react";
import { useParams, useNavigate, Link } from "react-router-dom";
import { motion } from "framer-motion";
import { Globe2, ArrowLeft, AlertCircle } from "lucide-react";

import { getAnalysisHistoryById } from "../config/api";
import AnimatedGrid from "../components/AnimatedGrid";
import FloatingParticles from "../components/FloatingParticles";
import { CardSkeleton, EmptyState } from "../components/Skeleton";

import ResultSummaryCard from "../components/ResultSummaryCard";
import MapViewer from "../components/MapViewer";
import InteractiveMapViewer from "../components/InteractiveMapViewer";
import SwipeCompareMap from "../components/SwipeCompareMap";
import ConfidenceFilter, { filterHotspotsByConfidence, CONFIDENCE_TIERS } from "../components/ConfidenceFilter";
import TransitionFilter, { filterByTransition } from "../components/TransitionFilter";
import ExplanationPanel from "../components/ExplanationPanel";
import TransitionTable from "../components/TransitionTable";
import ClassDistributionChart from "../components/ClassDistributionChart";
import VerificationPanel from "../components/VerificationPanel";
import ModelReliabilityPanel from "../components/ModelReliabilityPanel";
import ModelReliabilityCard from "../components/ModelReliabilityCard";
import ChangeHotspotsCard from "../components/ChangeHotspotsCard";
import HotspotControls from "../components/HotspotControls";
import ClassLegend from "../components/ClassLegend";
import DownloadPanel from "../components/DownloadPanel";
import ResolutionDisclaimer from "../components/ResolutionDisclaimer";
import { Map as MapIcon, GitCompareArrows } from "lucide-react";
import {
  HOTSPOT_MODE, DEFAULT_PAGE_SIZE, TRANSITION_ALL,
  getFilteredHotspots, sliceForDisplay, getHotspotEmptyStateMessage, filterByModeAndTransition,
} from "../utils/hotspotFilters";

export default function AnalysisDetails() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [entry, setEntry] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // Same interactive-map state as Dashboard.jsx (Prompts 4-7), scoped to
  // this saved entry — resets whenever a different history id is loaded.
  const [focusHotspot, setFocusHotspot] = useState(null);
  const [confidenceTier, setConfidenceTier] = useState("all");
  const [transitionFilter, setTransitionFilter] = useState("all");
  const [mapView, setMapView] = useState("interactive"); // interactive | swipe | classic
  // Change Hotspots feature state — independent of transitionFilter above
  // (which only drives the Transition Table). Resets with everything else
  // whenever a different saved history entry is loaded.
  const [hotspotMode, setHotspotMode] = useState(HOTSPOT_MODE.TOP10);
  const [hotspotTransition, setHotspotTransition] = useState(TRANSITION_ALL);
  const [hotspotVisibleCount, setHotspotVisibleCount] = useState(DEFAULT_PAGE_SIZE);

  useEffect(() => {
    setFocusHotspot(null);
    setConfidenceTier("all");
    setTransitionFilter("all");
    setMapView("interactive");
    setHotspotMode(HOTSPOT_MODE.TOP10);
    setHotspotTransition(TRANSITION_ALL);
    setHotspotVisibleCount(DEFAULT_PAGE_SIZE);
  }, [id]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    getAnalysisHistoryById(id)
      .then(({ data }) => {
        if (!active) return;
        if (data.success) setEntry(data.entry);
        else setError(data.message || "Analysis not found.");
      })
      .catch((err) => {
        if (!active) return;
        setError(err.response?.data?.message || "Could not load this analysis.");
      })
      .finally(() => active && setLoading(false));
    return () => { active = false; };
  }, [id]);

  const result = entry?.result; // full predict.py payload, if it was stored

  // Section R — same shared filtered set for both the list and the map's
  // markers (see Dashboard.jsx for the identical pattern/rationale).
  const filteredHotspots = result
    ? getFilteredHotspots({ hotspots: result.change_hotspots || [], hotspotMode, hotspotTransition, confidenceTier })
    : [];

  return (
    <div className="min-h-screen relative" style={{ background: "#050505" }}>
      <AnimatedGrid className="opacity-40" />
      <FloatingParticles />

      <div
        className="absolute top-0 left-1/2 -translate-x-1/2 w-[800px] h-[400px] pointer-events-none"
        style={{
          background: "radial-gradient(ellipse at top, rgba(239,68,68,0.06) 0%, transparent 70%)",
          filter: "blur(60px)",
        }}
        aria-hidden="true"
      />

      <div className="relative z-10 min-h-screen flex flex-col">
        <header
          className="sticky top-0 z-50 backdrop-blur-xl"
          style={{ background: "rgba(5,5,5,0.85)", borderBottom: "1px solid rgba(255,255,255,0.06)" }}
        >
          <div className="max-w-7xl mx-auto px-6 py-4 flex items-center justify-between">
            <Link to="/dashboard" className="flex items-center gap-2.5 group cursor-pointer" aria-label="Back to dashboard">
              <motion.div className="relative w-7 h-7" whileHover={{ rotate: 12, scale: 1.08 }}>
                <div className="absolute inset-0 rounded-lg bg-gradient-to-br from-red-500 to-orange-500" />
                <Globe2 size={14} className="absolute inset-0 m-auto text-white" />
              </motion.div>
              <span className="font-bold text-base text-white hidden sm:block" style={{ fontFamily: "Poppins, sans-serif" }}>
                Geo<span className="text-transparent bg-clip-text bg-gradient-to-r from-red-400 to-orange-400">Temporal</span>
                <span className="text-[#A1A1AA] font-light"> AI</span>
              </span>
            </Link>
            <motion.button
              onClick={() => navigate("/history")}
              whileHover={{ x: -2 }}
              className="flex items-center gap-1.5 text-sm text-[#A1A1AA] hover:text-white transition-colors cursor-pointer"
              style={{ fontFamily: "Inter, sans-serif" }}
            >
              <ArrowLeft size={14} /> History
            </motion.button>
          </div>
        </header>

        <main className="flex-1 max-w-7xl mx-auto w-full px-6 py-10">
          {loading && (
            <div className="flex flex-col gap-6">
              <CardSkeleton height={140} />
              <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
                <CardSkeleton height={300} />
                <CardSkeleton height={300} />
              </div>
            </div>
          )}

          {!loading && error && (
            <EmptyState
              icon={AlertCircle}
              title="Couldn't load this analysis"
              desc={error}
              action={
                <motion.button
                  onClick={() => navigate("/history")}
                  whileHover={{ scale: 1.03 }}
                  className="px-5 py-2.5 rounded-xl text-sm font-medium text-white cursor-pointer"
                  style={{ background: "linear-gradient(135deg, #EF4444, #F97316)", fontFamily: "Inter, sans-serif" }}
                >
                  Back to History
                </motion.button>
              }
            />
          )}

          {!loading && !error && entry && (
            <motion.div
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4 }}
              className="flex flex-col gap-6"
            >
              <div className="mb-2">
                <p className="text-xs font-semibold tracking-widest uppercase text-red-400 mb-2" style={{ fontFamily: "Inter, sans-serif" }}>
                  Saved Analysis · {new Date(entry.createdAt).toLocaleDateString(undefined, { year: "numeric", month: "long", day: "numeric" })}
                </p>
                <h1 className="text-2xl sm:text-3xl font-bold text-white" style={{ fontFamily: "Poppins, sans-serif" }}>
                  {entry.startYear} → {entry.endYear}
                </h1>
              </div>

              {result ? (
                <>
                  <ResultSummaryCard result={result} />

                  {/* Prompts 4/6 — map view switcher: Interactive GIS viewer,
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

                  <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
                    <div className="flex flex-col gap-6">
                      {mapView === "classic" && (
                        <MapViewer maps={result.maps} yearStart={result.year_start} yearEnd={result.year_end} result={result} />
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

                  {/* Change Hotspots — same Hotspot Type / Transition /
                      Confidence pipeline as Dashboard.jsx's live results
                      tab, applied here to the saved history entry's
                      stored result (no re-inference, no re-fetch — pure
                      client-side filtering of `result`). */}
                  {result.change_hotspots?.length > 0 && (() => {
                    const { items, total, hasMore } = sliceForDisplay(filteredHotspots, hotspotMode, hotspotVisibleCount);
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

                  <ExplanationPanel explanations={result.explanations || []} result={result} />

                  <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
                    <VerificationPanel verification={result.verification} />
                    <ModelReliabilityPanel reliability={result.model_reliability} />
                  </div>

                  <DownloadPanel result={result} />
                </>
              ) : (
                // Older history entries saved before rawResult was stored —
                // fall back to the flattened summary fields only.
                <>
                  <div
                    className="rounded-3xl p-6 sm:p-8"
                    style={{ background: "rgba(255,255,255,0.025)", border: "1px solid rgba(255,255,255,0.08)" }}
                  >
                    <p className="text-sm text-[#A1A1AA] mb-4" style={{ fontFamily: "Inter, sans-serif" }}>
                      Full result data wasn't saved for this analysis. Showing the summary that was recorded:
                    </p>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                      <div>
                        <p className="text-xs text-[#777]">Changed Area</p>
                        <p className="text-lg font-bold text-white">{entry.changedAreaHa?.toFixed(2)} ha</p>
                      </div>
                      <div>
                        <p className="text-xs text-[#777]">Confidence</p>
                        <p className="text-lg font-bold text-white">{entry.confidence?.toFixed(1)}%</p>
                      </div>
                      <div>
                        <p className="text-xs text-[#777]">Dominant Transition</p>
                        <p className="text-sm font-medium text-white">{entry.dominantTransition || "N/A"}</p>
                      </div>
                      <div>
                        <p className="text-xs text-[#777]">Urban Expansion</p>
                        <p className="text-lg font-bold text-white">{entry.urbanExpansionArea?.toFixed(2)} ha</p>
                      </div>
                    </div>
                  </div>
                  <ModelReliabilityCard flat={{ meanIoU: entry.meanIoU, meanF1: entry.meanF1, valAUC: entry.valAUC }} />
                </>
              )}

              <ResolutionDisclaimer />
            </motion.div>
          )}
        </main>
      </div>
    </div>
  );
}