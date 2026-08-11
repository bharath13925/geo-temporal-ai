/**
 * utils/hotspotFilters.js
 * ===========================
 * Change Hotspots feature — pure client-side filtering/ranking logic over
 * an already-fetched `result.change_hotspots` array. NOTHING in this file
 * ever calls the API, so changing hotspot type / ranking / confidence can
 * never trigger inference, model loading, or a network round-trip — it's
 * a slice-and-sort operation over data already in memory (Section 13/14/18
 * of the spec).
 *
 * Backend note: predict.py's `_detect_change_hotspots()` now returns ALL
 * detected hotspots (previously capped to 10) — this file is what applies
 * the "Top 10 Overall" default and the other views on top of that full
 * list, entirely on the client.
 */

import { filterHotspotsByConfidence } from "../components/ConfidenceFilter";

export const POLICY_SENSITIVE_TOOLTIP =
  "Policy-sensitive transitions are land-cover conversions that may warrant additional investigation. This classification does not determine legal status; verification requires independent zoning, cadastral, permit, or regulatory information.";

export const HOTSPOT_TYPE = {
  TOP10: "top10",
  POLICY_SENSITIVE: "policySensitive",
  ALL: "all",
};

export const RANKING_MODE = {
  TOP10: "top10",
  ALL: "all",
};

export const DEFAULT_PAGE_SIZE = 20;

/** Unique transition labels actually present in this analysis's hotspot
 *  list — never hard-coded, so the dropdown always matches whatever the
 *  inference actually produced for THIS year pair (Section 2). */
export function getUniqueTransitionLabels(hotspots = []) {
  const seen = new Set();
  const out = [];
  hotspots.forEach((h) => {
    if (h?.transition && !seen.has(h.transition)) {
      seen.add(h.transition);
      out.push(h.transition);
    }
  });
  return out.sort((a, b) => a.localeCompare(b));
}

/** Full option list for the "Hotspot Type" dropdown: the three fixed
 *  views plus every transition actually present, built dynamically. */
export function getHotspotTypeOptions(hotspots = []) {
  return [
    { value: HOTSPOT_TYPE.TOP10, label: "Top 10 Overall" },
    { value: HOTSPOT_TYPE.POLICY_SENSITIVE, label: "Policy-Sensitive" },
    { value: HOTSPOT_TYPE.ALL, label: "All Transitions" },
    ...getUniqueTransitionLabels(hotspots).map((label) => ({ value: label, label })),
  ];
}

/** Filters the hotspot list by "type" — one of the three fixed modes, or
 *  a specific transition label (Section 6). Does NOT sort or slice. */
export function filterHotspotsByType(hotspots = [], type) {
  if (!type || type === HOTSPOT_TYPE.TOP10 || type === HOTSPOT_TYPE.ALL) {
    return hotspots;
  }
  if (type === HOTSPOT_TYPE.POLICY_SENSITIVE) {
    // Section 19 — purely the backend's deterministic flag, never
    // re-derived from confidence or anything else here.
    return hotspots.filter((h) => h.is_policy_sensitive === true);
  }
  return hotspots.filter((h) => h.transition === type);
}

export function sortHotspotsByArea(hotspots = []) {
  return [...hotspots].sort((a, b) => (b.area_ha ?? 0) - (a.area_ha ?? 0));
}

/**
 * The single combined pipeline used by both Dashboard.jsx and
 * AnalysisDetails.jsx: type filter -> confidence filter (existing,
 * unchanged ConfidenceFilter logic) -> sort by area desc -> ranking/
 * pagination slice. Returns { items, total, hasMore }.
 *
 * "Top 10 Overall" always forces exactly 10 records regardless of the
 * ranking selector (Section 9: that IS what "Top 10 Overall" means).
 * Every other hotspot type respects `rankingMode`: "top10" slices to 10,
 * "all" paginates via `visibleCount` so large result sets never get
 * dumped into the DOM at once (Section 5/18).
 */
export function getVisibleHotspots({
  hotspots = [],
  hotspotType = HOTSPOT_TYPE.TOP10,
  confidenceTier = "all",
  rankingMode = RANKING_MODE.TOP10,
  visibleCount = DEFAULT_PAGE_SIZE,
}) {
  const byType = filterHotspotsByType(hotspots, hotspotType);
  const byConfidence = filterHotspotsByConfidence(byType, confidenceTier);
  const sorted = sortHotspotsByArea(byConfidence);

  const forcedTop10 = hotspotType === HOTSPOT_TYPE.TOP10;
  const effectiveRanking = forcedTop10 ? RANKING_MODE.TOP10 : rankingMode;

  if (effectiveRanking === RANKING_MODE.TOP10) {
    return { items: sorted.slice(0, 10), total: sorted.length, hasMore: false };
  }
  const items = sorted.slice(0, visibleCount);
  return { items, total: sorted.length, hasMore: visibleCount < sorted.length };
}

/** Empty-state copy, distinguishing "nothing matched this filter" from
 *  the policy-sensitive-specific wording the spec asks for (Section 17). */
export function getHotspotEmptyStateMessage(hotspotType, confidenceTier) {
  if (hotspotType === HOTSPOT_TYPE.POLICY_SENSITIVE && confidenceTier === "all") {
    return "No policy-sensitive transitions detected in the current analysis.";
  }
  return "No hotspots match the current filters.";
}