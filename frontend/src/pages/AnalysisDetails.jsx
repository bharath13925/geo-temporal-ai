/**
 * AnalysisDetails.jsx
 * ======================
 * Full detail view for a single saved history entry (GET /api/history/:id).
 * Renders the same rich result components used on the live Dashboard
 * results tab, fed from the stored `rawResult` snapshot rather than a
 * fresh inference call.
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
import ExplanationPanel from "../components/ExplanationPanel";
import TransitionTable from "../components/TransitionTable";
import ClassDistributionChart from "../components/ClassDistributionChart";
import VerificationPanel from "../components/VerificationPanel";
import ModelReliabilityPanel from "../components/ModelReliabilityPanel";
import ModelReliabilityCard from "../components/ModelReliabilityCard";
import ChangeHotspotsCard from "../components/ChangeHotspotsCard";
import ClassLegend from "../components/ClassLegend";
import DownloadPanel from "../components/DownloadPanel";
import ResolutionDisclaimer from "../components/ResolutionDisclaimer";

export default function AnalysisDetails() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [entry, setEntry] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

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

                  <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
                    <div className="flex flex-col gap-6">
                      <MapViewer maps={result.maps} yearStart={result.year_start} yearEnd={result.year_end} />
                      <ClassLegend compact />
                    </div>
                    <div className="flex flex-col gap-6">
                      <TransitionTable
                        transitions={result.transition_stats || []}
                        totalChanged={result.changed_pixels || 0}
                      />
                      <ClassDistributionChart
                        distBefore={result.class_distribution_before}
                        distAfter={result.class_distribution_after}
                        yearStart={result.year_start}
                        yearEnd={result.year_end}
                      />
                    </div>
                  </div>

                  {result.change_hotspots?.length > 0 && (
                    <ChangeHotspotsCard hotspots={result.change_hotspots} />
                  )}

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