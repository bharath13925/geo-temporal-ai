/**
 * utils/hotspotFilters.js
 * ===========================
 * Change Hotspots feature — pure client-side filtering/ranking/pagination
 * logic over an already-fetched `result.change_hotspots` array. Nothing
 * here ever calls the API — changing any control is a slice/sort
 * operation over data already in memory, so it can never trigger
 * inference (Sections AE/13/18).
 *
 * REVISION — this app's hotspot controls are now TWO independent
 * dropdowns, per the updated spec:
 *   "Hotspot Type: [Top 10 Overall ▼]"   -> HOTSPOT_MODE (3 fixed values)
 *   "Transition:   [All Transitions ▼]"  -> a specific transition label,
 *                                            or "all"
 * plus the existing (unchanged) Confidence filter, and — new — an
 * independent "Hotspot markers" control on the INTERACTIVE MAP itself
 * (Off / Top 10 / Top 50 / All) that caps how many of the currently
 * filtered hotspots are drawn as map markers (Section Q — the map must
 * never default to showing 1000+ markers).
 *
 * getFilteredHotspots() is the single shared pipeline both the hotspot
 * LIST and the MAP markers are built from, so a hotspot removed by a
 * filter always disappears from both places at once (Section R).
 */

import { filterHotspotsByConfidence } from "../components/ConfidenceFilter";

export const POLICY_SENSITIVE_TOOLTIP =
  "Policy-sensitive transitions are land-cover conversions that may warrant additional investigation. This classification does not determine legal status; verification requires independent zoning, cadastral, permit, or regulatory information.";

// ── Hotspot Type (mode) ──────────────────────────────────────────────────
export const HOTSPOT_MODE = {
  TOP10: "top10",
  POLICY_SENSITIVE: "policySensitive",
  ALL: "all",
};

export const HOTSPOT_MODE_OPTIONS = [
  { value: HOTSPOT_MODE.TOP10, label: "Top 10 Overall" },
  { value: HOTSPOT_MODE.POLICY_SENSITIVE, label: "Policy-Sensitive" },
  { value: HOTSPOT_MODE.ALL, label: "All Hotspots" },
];

// ── Transition (independent second dropdown) ────────────────────────────
export const TRANSITION_ALL = "all";

// ── Map marker display cap (Section Q — never default to 1000+ markers) ──
export const MARKER_LIMIT = { OFF: "off", TOP10: "top10", TOP50: "top50", ALL: "all" };

export const MARKER_LIMIT_OPTIONS = [
  { value: MARKER_LIMIT.OFF, label: "Off" },
  { value: MARKER_LIMIT.TOP10, label: "Top 10" },
  { value: MARKER_LIMIT.TOP50, label: "Top 50" },
  { value: MARKER_LIMIT.ALL, label: "All" },
];

export const DEFAULT_PAGE_SIZE = 20;

/** Unique transition labels actually present in this analysis's hotspot
 *  list — never hard-coded (Section D: "Do NOT hard-code a fake list"). */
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

/** Options for the "Transition" dropdown — "All Transitions" plus every
 *  transition actually present, built dynamically from real data. */
export function getTransitionFilterOptions(hotspots = []) {
  return [
    { value: TRANSITION_ALL, label: "All Transitions" },
    ...getUniqueTransitionLabels(hotspots).map((label) => ({ value: label, label })),
  ];
}

function filterByMode(hotspots, mode) {
  if (mode === HOTSPOT_MODE.POLICY_SENSITIVE) {
    // Section 19-equivalent — purely the backend's deterministic,
    // confidence-independent flag, never re-derived here.
    return hotspots.filter((h) => h.is_policy_sensitive === true);
  }
  // TOP10 and ALL both start from the full set; the "top 10" cap is
  // applied at DISPLAY time (sliceForDisplay), not here, so the map's
  // independent marker-limit control can still see the full filtered set.
  return hotspots;
}

function filterByTransitionLabel(hotspots, label) {
  if (!label || label === TRANSITION_ALL) return hotspots;
  return hotspots.filter((h) => h.transition === label);
}

export function sortHotspotsByArea(hotspots = []) {
  return [...hotspots].sort((a, b) => (b.area_ha ?? 0) - (a.area_ha ?? 0));
}

/** Mode + transition only (no confidence) — used to compute the
 *  Confidence pill counts, so switching mode/transition keeps those
 *  counts honest (Section P: "counts should come from the actual
 *  hotspot dataset"). */
export function filterByModeAndTransition(hotspots = [], mode, transitionLabel) {
  return filterByTransitionLabel(filterByMode(hotspots, mode), transitionLabel);
}

/**
 * The single shared pipeline: mode -> transition -> confidence -> sort.
 * Both the hotspot LIST and the MAP markers derive from this SAME array,
 * so a hotspot excluded by any filter is guaranteed to vanish from both
 * (Section R). Does not slice/paginate — see sliceForDisplay /
 * sliceForMarkers for that.
 */
export function getFilteredHotspots({ hotspots = [], hotspotMode, hotspotTransition, confidenceTier }) {
  const byModeAndTransition = filterByModeAndTransition(hotspots, hotspotMode, hotspotTransition);
  const byConfidence = filterHotspotsByConfidence(byModeAndTransition, confidenceTier);
  return sortHotspotsByArea(byConfidence);
}

/**
 * LIST display slicing: "Top 10 Overall" always shows exactly the top 10
 * (Section L/N — that IS the definition of this mode). Every other mode
 * paginates via `visibleCount` with a "Load more" affordance instead of
 * dumping a large array into the DOM at once.
 */
export function sliceForDisplay(filteredHotspots = [], hotspotMode, visibleCount = DEFAULT_PAGE_SIZE) {
  if (hotspotMode === HOTSPOT_MODE.TOP10) {
    return { items: filteredHotspots.slice(0, 10), total: filteredHotspots.length, hasMore: false };
  }
  return {
    items: filteredHotspots.slice(0, visibleCount),
    total: filteredHotspots.length,
    hasMore: visibleCount < filteredHotspots.length,
  };
}

/**
 * MAP marker slicing (Section Q) — an INDEPENDENT cap applied on top of
 * the same filtered set the list uses, so the user can e.g. browse "All
 * Hotspots" in the paginated list while the map still only draws its own
 * Top 10/50 markers (or none) to keep the raster legible by default.
 */
export function sliceForMarkers(filteredHotspots = [], markerLimit) {
  switch (markerLimit) {
    case MARKER_LIMIT.OFF:
      return [];
    case MARKER_LIMIT.TOP10:
      return filteredHotspots.slice(0, 10);
    case MARKER_LIMIT.TOP50:
      return filteredHotspots.slice(0, 50);
    case MARKER_LIMIT.ALL:
    default:
      return filteredHotspots;
  }
}

/** Empty-state copy (Section 17-equivalent) — distinguishes the
 *  Policy-Sensitive-specific wording from the generic "no matches". */
export function getHotspotEmptyStateMessage(hotspotMode, hotspotTransition, confidenceTier) {
  if (
    hotspotMode === HOTSPOT_MODE.POLICY_SENSITIVE &&
    (!hotspotTransition || hotspotTransition === TRANSITION_ALL) &&
    confidenceTier === "all"
  ) {
    return "No policy-sensitive transitions detected in the current analysis.";
  }
  return "No hotspots match the current filters.";
}