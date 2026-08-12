/**
 * utils/landCoverColors.js
 * ============================
 * Section K — land-cover CLASSES (Water, Trees, Grass, ...) and land-use
 * TRANSITIONS (Trees → Crops, ...) are different concepts and must not
 * share a color mapping. transitionColors.js owns transition colors;
 * this file is the single source of truth for land-cover CLASS colors.
 *
 * predict.py already returns the authoritative mapping on every result —
 * `result.class_colors` ({class_id: [r,g,b]}) and `result.class_names`
 * ({class_id: name}) — so this prefers reading directly from the backend
 * result rather than re-declaring the palette a second time client-side.
 * A static fallback (identical values) is kept only for older cached
 * results that predate one of these fields, or for call sites that don't
 * have a `result` handy (e.g. a legend shown before any analysis ran).
 */

// Mirrors predict.py's CLASS_COLORS exactly — used ONLY as a fallback.
const FALLBACK_CLASS_COLORS = {
  0: "#0061FF", // Water
  1: "#00A800", // Trees
  2: "#7AB600", // Grass
  3: "#4E7A00", // Flooded Vegetation
  4: "#FFD800", // Crops
  5: "#946724", // Shrub & Scrub
  6: "#FF5050", // Built Area
  7: "#C8B48C", // Bare Ground
  8: "#FFFFFF", // Snow & Ice
};

const FALLBACK_CLASS_NAMES = {
  0: "Water", 1: "Trees", 2: "Grass", 3: "Flooded Vegetation", 4: "Crops",
  5: "Shrub & Scrub", 6: "Built Area", 7: "Bare Ground", 8: "Snow & Ice",
};

function rgbArrayToHex(rgb) {
  if (!Array.isArray(rgb) || rgb.length < 3) return null;
  return "#" + rgb.slice(0, 3).map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0")).join("");
}

/** Returns [{ id, name, color }] in class-id order, sourced from the
 *  backend result when available. */
export function getLandCoverClasses(result = null) {
  const names = result?.class_names || FALLBACK_CLASS_NAMES;
  const colors = result?.class_colors || null;

  return Object.keys(names)
    .map(Number)
    .sort((a, b) => a - b)
    .map((id) => ({
      id,
      name: names[id],
      color: (colors && rgbArrayToHex(colors[id])) || FALLBACK_CLASS_COLORS[id] || "#A1A1AA",
    }));
}

/** Color for a single class, by id or by name. */
export function getLandCoverColor(result, { id, name } = {}) {
  const classes = getLandCoverClasses(result);
  const match = id != null ? classes.find((c) => c.id === id) : classes.find((c) => c.name === name);
  return match?.color ?? "#A1A1AA";
}