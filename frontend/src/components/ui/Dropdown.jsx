/**
 * components/ui/Dropdown.jsx
 * ==============================
 * MAIN PROBLEM 1 FIX — replaces every native <select> in the app
 * (Transition filters, Hotspot Type/Transition filters, GeoTIFF layer
 * picker, hotspot marker-limit control) with a custom, fully dark-themed,
 * accessible listbox. Native <select> popups render using the OS/browser's
 * own styling — on many platforms that's a plain white box that clashes
 * with the app's dark UI, can't be restyled with CSS, and was exactly the
 * "giant white rectangle" reported.
 *
 * Design goals (all explicitly requested):
 *   - dark background / dark border / rounded corners / light readable text
 *   - orange/red accent consistent with the rest of the app
 *   - visible hover, selected, and keyboard-focus states
 *   - bounded max-height with its OWN scrollbar (never the page/map)
 *   - closes on outside click, Escape, or selecting an option
 *   - full keyboard support: ArrowUp/Down, Home/End, Enter, Escape
 *   - each option can optionally carry a `color` swatch (used for
 *     transition dropdowns so the dropdown itself communicates transition
 *     identity via the same shared color, matching the map/legend/table)
 *
 * Usage:
 *   <Dropdown
 *     value={value}
 *     onChange={setValue}
 *     options={[{ value: "all", label: "All Transitions" }, { value: "x", label: "Trees → Crops", color: "#3fae1c" }]}
 *     ariaLabel="Transition filter"
 *   />
 */

import { useEffect, useRef, useState } from "react";
import { ChevronDown, Check } from "lucide-react";

export default function Dropdown({
  value,
  onChange,
  options = [],
  ariaLabel,
  className = "",
  buttonClassName = "",
  maxHeight = 260,
  minWidth = 150,
}) {
  const [open, setOpen] = useState(false);
  const [highlightIndex, setHighlightIndex] = useState(-1);
  const [alignRight, setAlignRight] = useState(false);
  const rootRef = useRef(null);
  const optionRefs = useRef([]);

  const selectedIndex = options.findIndex((o) => o.value === value);
  const selected = options[selectedIndex];

  // Close on outside click.
  useEffect(() => {
    function onDocPointerDown(e) {
      if (rootRef.current && !rootRef.current.contains(e.target)) setOpen(false);
    }
    document.addEventListener("mousedown", onDocPointerDown);
    return () => document.removeEventListener("mousedown", onDocPointerDown);
  }, []);

  // Section AG (responsive) — if opening the panel left-aligned would run
  // it off the right edge of the viewport, flip it to right-aligned
  // instead, so it never overflows outside the viewport on narrow screens.
  useEffect(() => {
    if (open && rootRef.current) {
      const rect = rootRef.current.getBoundingClientRect();
      const estimatedPanelWidth = 280; // matches the panel's maxWidth below
      setAlignRight(rect.left + estimatedPanelWidth > window.innerWidth - 12);
    }
  }, [open]);

  // When opening, start the keyboard-highlight on the current selection.
  useEffect(() => {
    if (open) setHighlightIndex(selectedIndex >= 0 ? selectedIndex : 0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  // Keep the highlighted option scrolled into view within the panel
  // (only the panel scrolls — never the page).
  useEffect(() => {
    if (open && optionRefs.current[highlightIndex]) {
      optionRefs.current[highlightIndex].scrollIntoView({ block: "nearest" });
    }
  }, [open, highlightIndex]);

  const commit = (idx) => {
    const opt = options[idx];
    if (opt) onChange(opt.value);
    setOpen(false);
  };

  const handleKeyDown = (e) => {
    if (!open) {
      if (e.key === "ArrowDown" || e.key === "ArrowUp" || e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        setOpen(true);
      }
      return;
    }
    switch (e.key) {
      case "ArrowDown":
        e.preventDefault();
        setHighlightIndex((i) => Math.min(i + 1, options.length - 1));
        break;
      case "ArrowUp":
        e.preventDefault();
        setHighlightIndex((i) => Math.max(i - 1, 0));
        break;
      case "Home":
        e.preventDefault();
        setHighlightIndex(0);
        break;
      case "End":
        e.preventDefault();
        setHighlightIndex(options.length - 1);
        break;
      case "Enter":
      case " ":
        e.preventDefault();
        commit(highlightIndex);
        break;
      case "Escape":
        e.preventDefault();
        setOpen(false);
        break;
      case "Tab":
        setOpen(false);
        break;
      default:
        break;
    }
  };

  return (
    <div ref={rootRef} className={`relative inline-block ${className}`}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        onKeyDown={handleKeyDown}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={ariaLabel}
        className={`flex items-center justify-between gap-2 text-xs rounded-lg px-3 py-1.5 text-white cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-red-500 transition-colors ${buttonClassName}`}
        style={{
          background: open ? "rgba(239,68,68,0.08)" : "rgba(255,255,255,0.05)",
          border: open ? "1px solid rgba(239,68,68,0.4)" : "1px solid rgba(255,255,255,0.1)",
          fontFamily: "Inter, sans-serif",
          minWidth,
        }}
      >
        <span className="flex items-center gap-1.5 truncate">
          {selected?.color && (
            <span
              className="w-2.5 h-2.5 rounded-sm shrink-0"
              style={{ background: selected.color, border: "1px solid rgba(255,255,255,0.25)" }}
              aria-hidden="true"
            />
          )}
          <span className="truncate">{selected?.label ?? "Select…"}</span>
        </span>
        <ChevronDown
          size={12}
          className="shrink-0 text-[#888]"
          style={{ transform: open ? "rotate(180deg)" : "none", transition: "transform 0.15s" }}
          aria-hidden="true"
        />
      </button>

      {open && (
        <ul
          role="listbox"
          aria-label={ariaLabel}
          tabIndex={-1}
          className={`absolute z-[2000] mt-1.5 ${alignRight ? "right-0" : "left-0"} min-w-full rounded-xl overflow-y-auto py-1`}
          style={{
            maxHeight,
            width: "max-content",
            maxWidth: 280,
            background: "rgba(10,10,12,0.98)",
            border: "1px solid rgba(255,255,255,0.14)",
            boxShadow: "0 16px 40px rgba(0,0,0,0.55)",
            fontFamily: "Inter, sans-serif",
          }}
        >
          {options.map((o, i) => {
            const isSelected = o.value === value;
            const isHighlighted = i === highlightIndex;
            return (
              <li
                key={o.value}
                ref={(el) => { optionRefs.current[i] = el; }}
                role="option"
                aria-selected={isSelected}
                onMouseEnter={() => setHighlightIndex(i)}
                onClick={() => commit(i)}
                className="flex items-center gap-2 px-3 py-2 text-xs cursor-pointer"
                style={{
                  color: isSelected ? "#f87171" : "#D4D4D8",
                  background: isHighlighted ? "rgba(255,255,255,0.07)" : "transparent",
                }}
              >
                {o.color && (
                  <span
                    className="w-2.5 h-2.5 rounded-sm shrink-0"
                    style={{ background: o.color, border: "1px solid rgba(255,255,255,0.25)" }}
                    aria-hidden="true"
                  />
                )}
                <span className="flex-1 truncate">{o.label}</span>
                {isSelected && <Check size={12} className="shrink-0 text-red-400" aria-hidden="true" />}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}