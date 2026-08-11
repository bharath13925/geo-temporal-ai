/**
 * utils/transitionColors.js
 * =============================
 * Single source of truth for "what color is this land-use transition"
 * on the FRONTEND side.
 *
 * WHY THIS FILE EXISTS (bug fix):
 * Previously, InteractiveMapViewer.jsx and MapViewer.jsx each hard-coded
 * their own short `transitionMap` legend array (~6 entries, e.g. "Trees →
 * Built", "Crops → Built", "→ Water" ...), while the transitionMap PNG
 * itself was colored server-side from a DIFFERENT hard-coded table in
 * predict.py. Any transition not in both lists (e.g. "Crops → Water",
 * "Shrub & Scrub → Trees") rendered as flat gray on the map with no
 * legend entry at all, or with a legend entry ("→ Water") missing its
 * source class. Map, legend, and table could all disagree.
 *
 * predict.py now computes a deterministic color per transition (golden-
 * angle hue stepping keyed on the transition code) and returns it as
 * `result.transition_colors` — a `{ "From → To": "#rrggbb" }` map built
 * from the transitions that ACTUALLY occurred, matching exactly what was
 * painted onto `result.maps.transitionMap`.
 *
 * getTransitionColor() below:
 *   1. Prefers `result.transition_colors[label]` — guaranteed pixel-exact
 *      match with the map PNG for any NEW analysis.
 *   2. Falls back to re-deriving the same deterministic color client-side
 *      (identical golden-angle formula) for OLDER cached History entries
 *      saved before `transition_colors` existed — so old results still
 *      get a distinct, stable color instead of generic gray.
 */

// Must match predict.py's utils/data_utils.py DW_CLASSES ordering exactly.
export const DW_CLASS_ORDER = [
  "Water", "Trees", "Grass", "Flooded Vegetation", "Crops",
  "Shrub & Scrub", "Built Area", "Bare Ground", "Snow & Ice",
];

const CLASS_ID_BY_NAME = DW_CLASS_ORDER.reduce((acc, name, idx) => {
  acc[name] = idx;
  return acc;
}, {});

/** Mirrors predict.py's _color_for_transition_code() exactly:
 *  golden-angle (137.508°) hue stepping seeded by the transition code,
 *  HSL(hue, 65%, 50%) — so the client-side fallback always agrees with
 *  what the backend would compute for the same transition. */
function hashColorForCode(code) {
  const hue = (code * 137.508) % 360;
  return `hsl(${hue.toFixed(1)}, 65%, 50%)`;
}

function codeForLabel(fromName, toName) {
  const fc = CLASS_ID_BY_NAME[fromName];
  const tc = CLASS_ID_BY_NAME[toName];
  if (fc == null || tc == null) return null;
  return fc * 10 + tc;
}

/**
 * Returns a CSS color string for a transition, given either:
 *   - a "From → To" label string, or
 *   - explicit fromName/toName
 * Looks up `result.transition_colors` first (exact backend color),
 * falling back to the deterministic hash for older/missing data.
 */
export function getTransitionColor(result, label, fromName, toName) {
  const serverColors = result?.transition_colors;
  if (label && serverColors && serverColors[label]) {
    return serverColors[label];
  }
  // Try to parse "From → To" if fromName/toName weren't given directly.
  let fn = fromName, tn = toName;
  if ((!fn || !tn) && label && label.includes("→")) {
    const [a, b] = label.split("→").map((s) => s.trim());
    fn = fn || a;
    tn = tn || b;
  }
  const code = codeForLabel(fn, tn);
  if (code == null) return "#9CA3AF"; // neutral gray — only when class names are unrecognized
  return hashColorForCode(code);
}

/**
 * Builds a full label -> color legend from a result object, sourced from
 * whichever transitions actually appear in `transitionStats` (each entry
 * already has `label`, `from_name`/`from_class` or similar from the
 * backend) — never a fixed/hard-coded list, and never missing a source
 * class the way "→ Water" used to.
 */
export function buildTransitionLegend(result, transitionStats = []) {
  return transitionStats.map((t) => ({
    label: t.label,
    color: getTransitionColor(result, t.label, t.from_name, t.to_name),
    pixelCount: t.pixel_count,
  }));
}