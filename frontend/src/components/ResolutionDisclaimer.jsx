/**
 * ResolutionDisclaimer.jsx
 * ===========================
 * Small, always-visible footer disclaimer about Sentinel-2's spatial
 * resolution limitation. Placed at the bottom of result-bearing pages.
 */

import { motion } from "framer-motion";
import { Info } from "lucide-react";

export default function ResolutionDisclaimer() {
  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.5 }}
      className="flex items-start gap-2.5 px-4 py-3 rounded-2xl"
      style={{ background: "rgba(255,255,255,0.02)", border: "1px solid rgba(255,255,255,0.06)" }}
    >
      <Info size={13} className="text-[#666] mt-0.5 shrink-0" />
      <p className="text-xs text-[#777] leading-relaxed" style={{ fontFamily: "Inter, sans-serif" }}>
        Results are derived from Sentinel-2 imagery (10 m resolution). Small-scale
        land-use changes may not be fully captured.
      </p>
    </motion.div>
  );
}