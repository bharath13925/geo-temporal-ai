/**
 * components/MapLegendToggle.jsx
 * ===================================
 * Section G/H/I/J fix — the transition/change-mask/confidence-map legend
 * used to be a permanently-visible box sitting on top of the map. On the
 * "All Transitions" view especially, that could grow tall enough to
 * meaningfully obscure the raster the map exists to show.
 *
 * Now: a small "Legend" pill button is the ONLY thing shown by default.
 * Clicking it opens a compact, fixed-width (220px), max-height,
 * dark/semi-transparent panel with its own scrollbar and a close button —
 * the map itself never scrolls and is never more than lightly covered in
 * one corner. Reused identically for the Transition Map, Change Mask, and
 * Confidence Map legends (all three are just different `legend` arrays).
 *
 * Clicking a legend row also toggles a "highlighted" transition (dims the
 * other rows) — this is the map's own lightweight way of "prominently
 * showing" a single transition (Section H) without needing per-pixel
 * re-rendering of the already-generated raster PNG, which the backend
 * doesn't expose (and shouldn't, to avoid re-running/duplicating
 * anything tied to the inference pipeline).
 */

import { useState } from "react";
import { Palette, X } from "lucide-react";

/**
 * @param {{color:string,label:string}[]} legend
 * @param {string} [title]
 * @param {string|null} [highlighted] - currently highlighted legend label
 * @param {(label:string)=>void} [onHighlight] - called when a row is clicked; pass null/omit to disable row interaction
 * @param {string} [position] - tailwind corner classes, default top-right
 */
export default function MapLegendToggle({
  legend,
  title = "Legend",
  highlighted = null,
  onHighlight,
  position = "top-3 right-3",
}) {
  const [open, setOpen] = useState(false);

  if (!legend || legend.length === 0) return null;

  return (
    <div className={`absolute ${position} z-[1000]`}>
      {!open ? (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-red-500"
          style={{
            background: "rgba(5,5,5,0.75)",
            border: "1px solid rgba(255,255,255,0.15)",
            color: "#D4D4D8",
            fontFamily: "Inter, sans-serif",
            backdropFilter: "blur(6px)",
          }}
          aria-label={`Show ${title.toLowerCase()}`}
        >
          <Palette size={12} /> Legend
        </button>
      ) : (
        <div
          className="rounded-xl overflow-hidden"
          style={{
            width: 220,
            background: "rgba(5,5,5,0.92)",
            border: "1px solid rgba(255,255,255,0.15)",
            backdropFilter: "blur(10px)",
            boxShadow: "0 12px 32px rgba(0,0,0,0.55)",
          }}
        >
          <div
            className="flex items-center justify-between px-3 py-2"
            style={{ borderBottom: "1px solid rgba(255,255,255,0.08)" }}
          >
            <span className="text-xs font-semibold text-white truncate" style={{ fontFamily: "Inter, sans-serif" }}>
              {title}
            </span>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="text-[#888] hover:text-white transition-colors cursor-pointer focus:outline-none shrink-0 ml-2"
              aria-label="Close legend"
            >
              <X size={13} />
            </button>
          </div>
          <div className="flex flex-col gap-1 p-2.5 overflow-y-auto" style={{ maxHeight: 200 }}>
            {legend.map(({ color, label }) => {
              const dimmed = highlighted && highlighted !== label;
              const interactive = !!onHighlight;
              const Tag = interactive ? "button" : "div";
              return (
                <Tag
                  key={label}
                  type={interactive ? "button" : undefined}
                  onClick={interactive ? () => onHighlight(highlighted === label ? null : label) : undefined}
                  className={`flex items-center gap-2 px-1.5 py-1 rounded-lg text-left text-xs ${interactive ? "cursor-pointer hover:bg-white/5" : ""}`}
                  style={{
                    fontFamily: "Inter, sans-serif",
                    color: dimmed ? "#666" : "#D4D4D8",
                    opacity: dimmed ? 0.55 : 1,
                    background: highlighted === label ? "rgba(239,68,68,0.08)" : "transparent",
                    transition: "opacity 0.15s, background 0.15s",
                  }}
                >
                  <span
                    className="w-3 h-3 rounded-sm shrink-0"
                    style={{ background: color, border: "1px solid rgba(255,255,255,0.2)" }}
                    aria-hidden="true"
                  />
                  <span className="truncate">{label}</span>
                </Tag>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}