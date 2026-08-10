/**
 * AnalysisPanel.jsx  (v4)  —  Prompt 2 (live WebSocket progress) + Prompt 3 (ETA)
 *                              + exact year-pair result cache (Requirement 2/8/9/10)
 * ====================================================================================
 * v4 changes vs v3:
 *   - POST /api/ml/analyze now returns one of THREE shapes, from the
 *     backend's cache check (services/analysisCache.js):
 *       { cached: true,  status: "cached",  result }      -> already analyzed
 *       { cached: false, status: "running", jobId|null }   -> someone else already running it
 *       { cached: false, status: "started", jobId }         -> this call just started it
 *   - CACHED: per Requirement 10, we do NOT show a fake inference
 *     progress bar. A brief "Existing result found — loading saved
 *     result…" banner is shown instead, then the result is handed
 *     straight to onResult().
 *   - RUNNING with no jobId yet: another request already owns this
 *     exact year pair but hasn't attached a Python job_id to it yet.
 *     This component polls GET /api/ml/analysis/:analysisId (Requirement
 *     8/9) until a jobId appears (then subscribes normally) or the
 *     analysis finishes/fails.
 *   - STARTED: unchanged from v3 — subscribes to the job's Socket.IO
 *     room and drives the real stage tracker + ETA exactly as before.
 *
 * Nothing about the live-progress/ETA machinery itself changed.
 */

import { useState, useEffect, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Calendar, Play, Loader2, AlertCircle, CheckCircle2,
  Satellite, ArrowLeftRight, Sparkles, Radar, Clock, DatabaseZap,
} from "lucide-react";
import { analyzeYears, getAvailableYears, getJobResult, getAnalysisStatus } from "../config/api";
import { useSocket } from "../context/SocketContext";
import useETA from "../hooks/useETA";
import StageProgressTracker, { PIPELINE_STAGES } from "./StageProgressTracker";

const DEFAULT_YEARS = [2017,2018,2019,2020,2021,2022,2023,2024,2025];

function YearGrid({ label, value, onChange, years, exclude, accent = "#EF4444" }) {
  return (
    <div>
      <label className="block text-xs font-semibold tracking-widest uppercase mb-3" style={{ fontFamily: "Inter, sans-serif", color: "#A1A1AA" }}>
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
                background: selected ? `linear-gradient(135deg, ${accent}, #F97316)` : "rgba(255,255,255,0.04)",
                border: selected ? `1px solid ${accent}` : "1px solid rgba(255,255,255,0.08)",
                boxShadow: selected ? `0 6px 20px ${accent}40` : "none",
              }}
            >
              {selected && (
                <motion.div layoutId={`year-glow-${label}`} className="absolute inset-0 rounded-xl" style={{ boxShadow: `0 0 0 2px ${accent}, 0 0 24px ${accent}50` }} transition={{ type: "spring", stiffness: 400, damping: 30 }} />
              )}
              <span className="relative">{y}</span>
            </motion.button>
          );
        })}
      </div>
    </div>
  );
}

function SatelliteLoader({ progress }) {
  const angle = (progress / 100) * 360;
  return (
    <div className="relative w-24 h-24 mx-auto mb-5">
      <motion.div className="absolute inset-0 rounded-full" style={{ border: "1px dashed rgba(239,68,68,0.3)" }} animate={{ rotate: 360 }} transition={{ duration: 8, repeat: Infinity, ease: "linear" }} />
      <motion.div className="absolute inset-0 m-auto w-8 h-8 rounded-full" style={{ background: "radial-gradient(circle, #F97316, #EF4444)" }} animate={{ scale: [1, 1.12, 1], opacity: [0.85, 1, 0.85] }} transition={{ duration: 1.6, repeat: Infinity, ease: "easeInOut" }} />
      <motion.div
        className="absolute w-4 h-4 rounded-full flex items-center justify-center"
        style={{ top: "50%", left: "50%", background: "#fff", boxShadow: "0 0 12px rgba(239,68,68,0.9)" }}
        animate={{ x: 44 * Math.cos((angle - 90) * (Math.PI / 180)), y: 44 * Math.sin((angle - 90) * (Math.PI / 180)) }}
        transition={{ type: "spring", stiffness: 60, damping: 14 }}
      >
        <Satellite size={9} className="text-red-500" />
      </motion.div>
      <motion.div className="absolute inset-0 rounded-full" style={{ background: "conic-gradient(from 0deg, transparent, rgba(239,68,68,0.18), transparent 30%)" }} animate={{ rotate: 360 }} transition={{ duration: 2.2, repeat: Infinity, ease: "linear" }} />
    </div>
  );
}

export default function AnalysisPanel({ onResult }) {
  const { subscribeToJob, connected } = useSocket();

  const [years,       setYears]       = useState(DEFAULT_YEARS);
  const [startYear,   setStartYear]   = useState(null);
  const [endYear,     setEndYear]     = useState(null);
  const [status,      setStatus]      = useState("idle"); // idle|loading|done|error
  const [error,       setError]       = useState("");
  const [jobId,       setJobId]       = useState(null);
  // Requirement 10 — true once the backend told us this exact year pair
  // was already fully analyzed (status:"cached"), so we skip the fake
  // inference-progress UI entirely and show a short "loading saved
  // result" state instead.
  const [cachedNotice, setCachedNotice] = useState(false);
  // Prompt 2: real stage index driven by socket "progress" events (no more
  // simulated setTimeout timeline).
  const [stageIndex,  setStageIndex]  = useState(0);
  // Prompt 3: raw stage_index -> timestamp map, fed to useETA for a real
  // (not guessed) remaining-time estimate.
  const [stageTimestamps, setStageTimestamps] = useState({});

  const pollRef = useRef(null);
  // Requirement 8/9 — separate poll timer used only while waiting for
  // ANOTHER request's job_id to attach to an already-running analysis.
  const attachPollRef = useRef(null);

  const { etaLabel, elapsedLabel } = useETA(status === "loading" && !cachedNotice, stageIndex, stageTimestamps, PIPELINE_STAGES.length);

  // Derive a 0-100 progress % from stage index for the bar/satellite —
  // real, not simulated: each completed stage is an equal 1/12 slice.
  const progress = Math.min(Math.round((stageIndex / PIPELINE_STAGES.length) * 100), 99);

  useEffect(() => {
    getAvailableYears()
      .then(r => { if (r.data?.years?.length) setYears(r.data.years); })
      .catch(() => {});
  }, []);

  // Clean up the "waiting for another request's jobId" poller on unmount.
  useEffect(() => {
    return () => clearInterval(attachPollRef.current);
  }, []);

  // ── Prompt 2: subscribe to the job's live progress once we have a jobId ──
  useEffect(() => {
    if (!jobId) return;

    const unsubscribe = subscribeToJob(
      jobId,
      (progressData) => {
        setStageIndex(progressData.stage_index);
        setStageTimestamps(prev => ({ ...prev, [progressData.stage_index]: progressData.timestamp * 1000 || Date.now() }));
      },
      (completeData) => {
        clearInterval(pollRef.current);
        if (completeData.success) {
          setStageIndex(PIPELINE_STAGES.length);
          setTimeout(() => { setStatus("done"); onResult(completeData.result); }, 400);
        } else {
          setError(completeData.error || "Analysis failed.");
          setStatus("error");
        }
      }
    );

    // Fallback safety net: if the socket connection drops mid-run, poll
    // the REST endpoint every 15s so the user is never permanently stuck.
    pollRef.current = setInterval(async () => {
      if (connected) return; // socket is healthy, no need to poll
      try {
        const { data } = await getJobResult(jobId);
        if (data.status === "done") {
          clearInterval(pollRef.current);
          setStageIndex(PIPELINE_STAGES.length);
          setStatus("done");
          onResult(data.result);
        } else if (data.status === "error") {
          clearInterval(pollRef.current);
          setError(data.error || "Analysis failed.");
          setStatus("error");
        } else if (typeof data.stage_index === "number") {
          setStageIndex(data.stage_index);
        }
      } catch {
        // job may not exist yet on first tick — ignore and retry next tick
      }
    }, 15000);

    return () => {
      unsubscribe();
      clearInterval(pollRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [jobId]);

  // ── Requirement 8/9 — waiting for ANOTHER request's job to attach ────────
  // Called when the backend responds { status: "running", jobId: null } —
  // this exact year pair is already being computed by a different
  // request, but that request hasn't attached a Python job_id yet. Poll
  // until it does (then subscribe normally), or until the analysis
  // finishes/fails outright.
  const pollForJobId = (analysisId) => {
    clearInterval(attachPollRef.current);
    attachPollRef.current = setInterval(async () => {
      try {
        const { data } = await getAnalysisStatus(analysisId);
        if (data.status === "completed") {
          clearInterval(attachPollRef.current);
          setStageIndex(PIPELINE_STAGES.length);
          setStatus("done");
          onResult(data.result);
        } else if (data.status === "failed") {
          clearInterval(attachPollRef.current);
          setError(data.errorMessage || "Analysis failed.");
          setStatus("error");
        } else if (data.jobId) {
          clearInterval(attachPollRef.current);
          setJobId(data.jobId);
        }
        // else: still running with no jobId yet — keep polling
      } catch {
        // transient — try again next tick
      }
    }, 3000);
  };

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
    setStageIndex(0);
    setStageTimestamps({});
    setJobId(null);
    setCachedNotice(false);
    clearInterval(attachPollRef.current);

    try {
      const { data } = await analyzeYears(startYear, endYear);
      if (!data.success) throw new Error(data.message || "Could not start analysis.");

      if (data.cached) {
        // Requirement 10 — already analyzed with the current model/
        // pipeline version. No fake progress bar; show a short "loading
        // saved result" state and hand the result straight through.
        setCachedNotice(true);
        setStageIndex(PIPELINE_STAGES.length);
        setTimeout(() => { setStatus("done"); onResult(data.result); }, 350);
        return;
      }

      if (data.status === "running" && !data.jobId) {
        // Requirement 8 — another request already owns this exact year
        // pair; wait for its job to attach instead of starting our own.
        pollForJobId(data.analysisId);
        return;
      }

      // status is "running" (with jobId already attached) or "started" —
      // either way, subscribe to that job's live progress normally.
      setJobId(data.jobId);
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
      style={{ background: "rgba(255,255,255,0.025)", border: "1px solid rgba(255,255,255,0.08)", backdropFilter: "blur(20px)" }}
    >
      <div className="absolute inset-0 rounded-3xl pointer-events-none" style={{ background: "linear-gradient(135deg, rgba(239,68,68,0.04) 0%, transparent 60%)" }} aria-hidden="true" />

      <div className="relative">
        <div className="flex items-center gap-3 mb-6">
          <motion.div className="w-10 h-10 rounded-xl flex items-center justify-center" style={{ background: "rgba(239,68,68,0.12)", border: "1px solid rgba(239,68,68,0.2)" }} whileHover={{ rotate: 12, scale: 1.08 }} transition={{ type: "spring", stiffness: 300 }}>
            <Satellite size={18} className="text-red-400" />
          </motion.div>
          <div className="flex-1">
            <h2 className="text-base font-semibold text-white" style={{ fontFamily: "Poppins, sans-serif" }}>
              Change Detection Analysis
            </h2>
            <p className="text-xs text-[#A1A1AA]" style={{ fontFamily: "Inter, sans-serif" }}>
              Select a year pair to analyse land-use change
            </p>
          </div>
          {/* Live socket status dot */}
          <span
            className="flex items-center gap-1.5 px-2 py-1 rounded-full text-[10px] font-medium shrink-0"
            style={{
              background: connected ? "rgba(34,197,94,0.1)" : "rgba(148,148,148,0.1)",
              color: connected ? "#4ade80" : "#888",
              border: connected ? "1px solid rgba(34,197,94,0.25)" : "1px solid rgba(148,148,148,0.2)",
              fontFamily: "Inter, sans-serif",
            }}
            title={connected ? "Live progress connected" : "Live progress offline — will fall back to polling"}
          >
            <span className="w-1.5 h-1.5 rounded-full" style={{ background: connected ? "#4ade80" : "#888" }} />
            {connected ? "Live" : "Offline"}
          </span>
        </div>

        <div className="relative flex flex-col gap-5 mb-6">
          <YearGrid label="Start Year" value={startYear} onChange={setStartYear} years={years} exclude={endYear} accent="#EF4444" />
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
          <YearGrid label="End Year" value={endYear} onChange={setEndYear} years={years} exclude={startYear} accent="#F97316" />
        </div>

        <AnimatePresence>
          {startYear && endYear && (
            <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} className="flex items-center justify-center gap-2 mb-5 overflow-hidden">
              <Sparkles size={12} className="text-orange-400" />
              <p className="text-xs text-[#A1A1AA]" style={{ fontFamily: "Inter, sans-serif" }}>
                Analysing a <span className="text-white font-medium">{Math.abs(endYear - startYear)}-year</span> span · {startYear} → {endYear}
              </p>
            </motion.div>
          )}
        </AnimatePresence>

        <AnimatePresence>
          {(status === "error" || error) && (
            <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} className="flex items-start gap-2.5 px-4 py-3 rounded-xl text-sm mb-4" style={{ background: "rgba(239,68,68,0.08)", border: "1px solid rgba(239,68,68,0.2)", color: "#fca5a5" }} role="alert">
              <AlertCircle size={15} className="shrink-0 mt-0.5" />
              <span style={{ fontFamily: "Inter, sans-serif" }}>{error}</span>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Requirement 10 — cached result: no fake progress bar, just a
            short, honest "already computed" notice. */}
        <AnimatePresence>
          {status === "loading" && cachedNotice && (
            <motion.div
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              className="flex items-center gap-2.5 px-4 py-3.5 rounded-xl text-sm mb-4"
              style={{ background: "rgba(34,197,94,0.08)", border: "1px solid rgba(34,197,94,0.2)", color: "#4ade80" }}
            >
              <DatabaseZap size={15} className="shrink-0" />
              <span style={{ fontFamily: "Inter, sans-serif" }}>
                Existing result found for this year pair — loading saved result…
              </span>
            </motion.div>
          )}
        </AnimatePresence>

        <AnimatePresence>
          {status === "loading" && !cachedNotice && (
            <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} className="mb-5 overflow-hidden">
              <div className="rounded-2xl p-6 flex flex-col gap-5" style={{ background: "rgba(0,0,0,0.25)", border: "1px solid rgba(255,255,255,0.06)" }}>
                <div>
                  <SatelliteLoader progress={progress} />

                  <div className="w-full h-1.5 rounded-full mb-3 overflow-hidden" style={{ background: "rgba(255,255,255,0.07)" }}>
                    <motion.div className="h-full rounded-full relative overflow-hidden" style={{ background: "linear-gradient(90deg, #EF4444, #F97316)" }} animate={{ width: `${progress}%` }} transition={{ duration: 0.8, ease: "easeOut" }}>
                      <motion.div className="absolute inset-0" style={{ background: "linear-gradient(90deg, transparent, rgba(255,255,255,0.5), transparent)" }} animate={{ x: ["-100%", "200%"] }} transition={{ duration: 1.4, repeat: Infinity, ease: "linear" }} />
                    </motion.div>
                  </div>

                  <AnimatePresence mode="wait">
                    <motion.p key={jobId ? stageIndex : "waiting"} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.3 }} className="text-xs text-[#A1A1AA] text-center flex items-center justify-center gap-1.5" style={{ fontFamily: "Inter, sans-serif" }}>
                      <Radar size={11} className="text-red-400 animate-pulse" />
                      {jobId
                        ? <>{PIPELINE_STAGES[Math.min(stageIndex, PIPELINE_STAGES.length - 1)]}<span className="text-[#555] ml-1">· {progress}%</span></>
                        : "This year pair is already being analyzed — waiting to attach to the running job…"}
                    </motion.p>
                  </AnimatePresence>

                  {/* Prompt 3 — live ETA + elapsed (only meaningful once we
                      have a jobId to actually drive real stage timestamps) */}
                  {jobId && (
                    <div className="flex items-center justify-center gap-4 mt-3">
                      <span className="flex items-center gap-1.5 text-xs text-[#777]" style={{ fontFamily: "Inter, sans-serif" }}>
                        <Clock size={11} /> Elapsed: <span className="text-white font-medium">{elapsedLabel || "0s"}</span>
                      </span>
                      <span className="flex items-center gap-1.5 text-xs text-[#777]" style={{ fontFamily: "Inter, sans-serif" }}>
                        <Clock size={11} className="text-orange-400" /> Remaining:{" "}
                        <span className="text-white font-medium">
                          {etaLabel || "Estimating…"}
                        </span>
                      </span>
                    </div>
                  )}
                </div>

                <StageProgressTracker currentStageIndex={jobId ? stageIndex : 0} />
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        <motion.button
          onClick={handleAnalyze}
          disabled={status === "loading"}
          whileHover={status !== "loading" ? { scale: 1.015 } : {}}
          whileTap={status !== "loading" ? { scale: 0.985 } : {}}
          className="relative w-full py-4 rounded-xl text-sm font-semibold text-white overflow-hidden flex items-center justify-center gap-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-red-400 focus-visible:ring-offset-2 focus-visible:ring-offset-black disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer"
          style={{
            background: status === "done" ? "linear-gradient(135deg, #22c55e, #16a34a)" : "linear-gradient(135deg, #EF4444, #dc2626, #F97316)",
            fontFamily: "Inter, sans-serif", willChange: "transform", transition: "background 0.4s",
          }}
          aria-label="Run analysis"
        >
          {status === "idle" && (<><Play size={15} fill="currentColor" /> Analyze Change Detection</>)}
          {status === "loading" && cachedNotice && (<><DatabaseZap size={15} /> Loading saved result…</>)}
          {status === "loading" && !cachedNotice && (<><Loader2 size={15} className="animate-spin" /> Processing…  {progress}%</>)}
          {status === "done" && (<><CheckCircle2 size={15} /> Analysis Complete</>)}
          {status === "error" && (<><Play size={15} fill="currentColor" /> Retry Analysis</>)}
        </motion.button>
      </div>
    </motion.div>
  );
}