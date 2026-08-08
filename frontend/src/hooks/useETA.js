import { useEffect, useRef, useState } from "react";

/**
 * useETA.js
 * ============
 * Prompt 3 — Estimated Time Remaining, computed dynamically from actual
 * elapsed wall-clock time and how far through the pipeline we are. NOTHING
 * is hardcoded — no per-stage duration table, no assumed total runtime.
 *
 * Method: classic streaming-progress ETA.
 *   elapsed        = now - startTime
 *   rate           = completedWeight / elapsed        (work done per ms)
 *   remainingWork  = totalWeight - completedWeight
 *   eta            = remainingWork / rate
 *
 * `stageIndex` (0-11) is converted into a 0..1 "weight" using the ACTUAL
 * durations observed for each already-completed stage this run — early on
 * (only 1-2 stages done) the estimate is naturally rougher, and tightens
 * as more real stage-transition timestamps come in. This is why it's fed
 * `stageTimestamps` (a map of stage_index -> ms-since-epoch), which
 * AnalysisPanel.jsx now populates from the real Socket.IO "progress"
 * events (Prompt 2) rather than a simulated timer.
 *
 * Falls back to simple elapsed/progress-ratio extrapolation until at
 * least 2 stage transitions have been observed.
 */
export default function useETA(isRunning, stageIndex, stageTimestamps, totalStages = 12) {
  const [etaMs, setEtaMs] = useState(null);
  const [elapsedMs, setElapsedMs] = useState(0);
  const startRef = useRef(null);
  const intervalRef = useRef(null);

  useEffect(() => {
    if (!isRunning) {
      startRef.current = null;
      setEtaMs(null);
      setElapsedMs(0);
      clearInterval(intervalRef.current);
      return;
    }

    if (!startRef.current) startRef.current = Date.now();

    intervalRef.current = setInterval(() => {
      const now = Date.now();
      const elapsed = now - startRef.current;
      setElapsedMs(elapsed);

      const doneStages = Object.keys(stageTimestamps || {}).map(Number);

      if (doneStages.length >= 2) {
        // Real per-stage timing observed this run: average ms/stage so far.
        const sorted = doneStages.sort((a, b) => a - b);
        const first = stageTimestamps[sorted[0]];
        const last = stageTimestamps[sorted[sorted.length - 1]];
        const msPerStage = (last - first) / Math.max(sorted.length - 1, 1);
        const remainingStages = totalStages - 1 - stageIndex;
        setEtaMs(Math.max(remainingStages * msPerStage, 0));
      } else if (stageIndex > 0) {
        // Fallback: simple elapsed/progress extrapolation.
        const fractionDone = stageIndex / totalStages;
        const projectedTotal = elapsed / Math.max(fractionDone, 0.01);
        setEtaMs(Math.max(projectedTotal - elapsed, 0));
      } else {
        setEtaMs(null); // not enough data yet
      }
    }, 1000);

    return () => clearInterval(intervalRef.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isRunning, stageIndex, stageTimestamps, totalStages]);

  return { etaMs, elapsedMs, etaLabel: formatDuration(etaMs), elapsedLabel: formatDuration(elapsedMs) };
}

function formatDuration(ms) {
  if (ms == null || !isFinite(ms) || ms < 0) return null;
  const totalSec = Math.round(ms / 1000);
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  if (m === 0) return `${s}s`;
  return `${m}m ${s.toString().padStart(2, "0")}s`;
}