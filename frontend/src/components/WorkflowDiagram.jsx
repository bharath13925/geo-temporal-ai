/**
 * WorkflowDiagram.jsx
 * ======================
 * A collapsible, dismissible panel showing the full inference pipeline:
 *   Sentinel-2 Images -> Siamese CNN -> U-Net Change Detection ->
 *   NDVI/NDBI Verification -> Confidence Estimation -> Visualization
 *
 * Shown once per session (persisted via component state lifted to
 * Dashboard so it survives tab switches but resets on reload), with an
 * animated connecting line and staggered node reveal. Examiners get an
 * instant mental model of the system before touching the controls.
 */

import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Satellite, Network, Layers, Leaf, Gauge, MonitorSmartphone,
  ChevronDown, X, Workflow,
} from "lucide-react";

const STEPS = [
  { icon: Satellite,        label: "Sentinel-2 Images",        desc: "Multi-spectral satellite input", color: "#60a5fa" },
  { icon: Network,          label: "Siamese CNN",               desc: "Pixel-level classification",     color: "#EF4444" },
  { icon: Layers,           label: "U-Net Change Detection",    desc: "Binary change probability",      color: "#F97316" },
  { icon: Leaf,             label: "NDVI / NDBI Verification",  desc: "Spectral cross-check",            color: "#4ade80" },
  { icon: Gauge,            label: "Confidence Estimation",     desc: "Fuzzy + spatial scoring",         color: "#A78BFA" },
  { icon: MonitorSmartphone,label: "Visualization Dashboard",   desc: "Maps, charts, explanations",      color: "#facc15" },
];

export default function WorkflowDiagram({ defaultOpen = true, onDismiss }) {
  const [open, setOpen] = useState(defaultOpen);
  const [dismissed, setDismissed] = useState(false);

  if (dismissed) return null;

  return (
    <motion.div
      initial={{ opacity: 0, y: -10 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, height: 0 }}
      transition={{ duration: 0.4 }}
      className="rounded-3xl overflow-hidden mb-6"
      style={{
        background: "rgba(255,255,255,0.025)",
        border: "1px solid rgba(255,255,255,0.08)",
        backdropFilter: "blur(20px)",
      }}
    >
      {/* Header / toggle bar */}
      <button
        onClick={() => setOpen(o => !o)}
        className="w-full flex items-center justify-between px-6 py-4 cursor-pointer focus:outline-none"
      >
        <div className="flex items-center gap-3">
          <motion.div
            className="w-8 h-8 rounded-lg flex items-center justify-center"
            style={{ background: "rgba(239,68,68,0.12)", border: "1px solid rgba(239,68,68,0.2)" }}
            animate={{ rotate: open ? 0 : -90 }}
            transition={{ duration: 0.3 }}
          >
            <Workflow size={14} className="text-red-400" />
          </motion.div>
          <div className="text-left">
            <p className="text-sm font-semibold text-white" style={{ fontFamily: "Poppins, sans-serif" }}>
              How This Works
            </p>
            <p className="text-xs text-[#A1A1AA]" style={{ fontFamily: "Inter, sans-serif" }}>
              The end-to-end detection pipeline
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <motion.div animate={{ rotate: open ? 180 : 0 }} transition={{ duration: 0.3 }}>
            <ChevronDown size={16} className="text-[#A1A1AA]" />
          </motion.div>
          <span
            role="button"
            tabIndex={0}
            onClick={(e) => { e.stopPropagation(); setDismissed(true); onDismiss?.(); }}
            onKeyDown={(e) => { if (e.key === "Enter") { e.stopPropagation(); setDismissed(true); } }}
            className="p-1.5 rounded-lg hover:bg-white/5 transition-colors cursor-pointer"
            aria-label="Dismiss workflow diagram"
          >
            <X size={14} className="text-[#666]" />
          </span>
        </div>
      </button>

      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
            style={{ overflow: "hidden" }}
          >
            <div className="px-6 pb-6 pt-1">
              {/* Desktop: horizontal flow / Mobile: vertical flow */}
              <div className="hidden md:flex items-center justify-between relative">
                {/* Connecting line */}
                <motion.div
                  className="absolute top-7 left-0 right-0 h-px"
                  style={{
                    background: "linear-gradient(90deg, rgba(239,68,68,0.4), rgba(249,115,22,0.4), rgba(167,139,250,0.4))",
                    transformOrigin: "left",
                  }}
                  initial={{ scaleX: 0 }}
                  animate={{ scaleX: 1 }}
                  transition={{ duration: 1.2, ease: "easeInOut" }}
                />
                {STEPS.map((step, i) => (
                  <motion.div
                    key={step.label}
                    initial={{ opacity: 0, y: 14 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.4, delay: 0.15 + i * 0.12 }}
                    className="relative flex flex-col items-center text-center px-2 z-10"
                    style={{ flex: 1 }}
                  >
                    <motion.div
                      whileHover={{ scale: 1.12, y: -4 }}
                      className="w-14 h-14 rounded-2xl flex items-center justify-center mb-2.5"
                      style={{
                        background: `${step.color}15`,
                        border: `1px solid ${step.color}35`,
                        boxShadow: `0 8px 24px ${step.color}15`,
                      }}
                    >
                      <step.icon size={20} style={{ color: step.color }} />
                    </motion.div>
                    <p className="text-xs font-semibold text-white leading-tight" style={{ fontFamily: "Inter, sans-serif" }}>
                      {step.label}
                    </p>
                    <p className="text-[10px] text-[#666] mt-1 leading-tight max-w-[110px]" style={{ fontFamily: "Inter, sans-serif" }}>
                      {step.desc}
                    </p>
                  </motion.div>
                ))}
              </div>

              {/* Mobile vertical flow */}
              <div className="flex md:hidden flex-col gap-0 relative">
                <div
                  className="absolute left-7 top-2 bottom-2 w-px"
                  style={{ background: "linear-gradient(180deg, rgba(239,68,68,0.4), rgba(167,139,250,0.4))" }}
                />
                {STEPS.map((step, i) => (
                  <motion.div
                    key={step.label}
                    initial={{ opacity: 0, x: -14 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ duration: 0.4, delay: 0.1 + i * 0.1 }}
                    className="relative flex items-center gap-3 py-2.5 z-10"
                  >
                    <div
                      className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
                      style={{ background: `${step.color}15`, border: `1px solid ${step.color}35` }}
                    >
                      <step.icon size={16} style={{ color: step.color }} />
                    </div>
                    <div>
                      <p className="text-xs font-semibold text-white" style={{ fontFamily: "Inter, sans-serif" }}>
                        {step.label}
                      </p>
                      <p className="text-[11px] text-[#666]" style={{ fontFamily: "Inter, sans-serif" }}>
                        {step.desc}
                      </p>
                    </div>
                  </motion.div>
                ))}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}