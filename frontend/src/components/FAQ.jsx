import { useRef, useState } from "react";
import { motion, AnimatePresence, useInView } from "framer-motion";
import { ChevronDown, HelpCircle } from "lucide-react";

const faqs = [
  {
    q: "What satellite data is supported?",
    a: "The platform ingests Sentinel-2 (10–60m, 13 bands), Landsat 8/9 (30m, optical + thermal), and Planet NICFI (4.77m, monthly mosaics). All data is automatically co-registered, atmospherically corrected, and cloud-masked before analysis.",
  },
  {
    q: "How does temporal change detection work?",
    a: "Each image pair undergoes radiometric normalization and is fed to a Siamese CNN that encodes both scenes independently, then computes difference embeddings. A temporal attention module weights multi-date observations (2017–2025) to isolate genuine land-use transitions from seasonal variance and sensor artifacts.",
  },
  {
    q: "What explainability methods are used?",
    a: "The platform generates SHAP (SHapley Additive exPlanations) attribution maps at the band level, LIME perturbation saliency for spatial regions, and Grad-CAM++ heatmaps from the U-Net decoder. Each prediction is accompanied by a confidence interval and a ranked list of contributing spectral features.",
  },
  {
    q: "Can results be visualized and exported?",
    a: "Yes. Change maps render interactively as GeoTIFF, Cloud-Optimized GeoTIFF (COG), GeoJSON, and Shapefile. The platform integrates with QGIS, ArcGIS, and Google Earth Engine via WMS/WMTS endpoints, and all outputs carry ISO 19115 metadata for institutional compliance.",
  },
  {
    q: "How accurate is the prediction model?",
    a: "On the withheld LUCAS 2022 validation set, the ensemble achieves 95.2% overall accuracy and a mean IoU of 0.87 across 11 land-cover classes. Fuzzy confidence scores flag low-confidence pixels (uncertainty > 0.3), giving analysts a principled triage layer for manual review.",
  },
];

function FAQItem({ item, index, open, onToggle }) {
  const ref = useRef(null);
  const inView = useInView(ref, { once: true, margin: "-60px" });

  return (
    <motion.div
      ref={ref}
      initial={{ opacity: 0, y: 24 }}
      animate={inView ? { opacity: 1, y: 0 } : {}}
      transition={{ duration: 0.55, delay: index * 0.08, ease: [0.16, 1, 0.3, 1] }}
      className="rounded-2xl overflow-hidden"
      style={{
        background: open ? "rgba(239,68,68,0.04)" : "rgba(255,255,255,0.025)",
        border: open ? "1px solid rgba(239,68,68,0.2)" : "1px solid rgba(255,255,255,0.07)",
        transition: "background 0.3s, border-color 0.3s",
      }}
    >
      <button
        onClick={onToggle}
        className="w-full flex items-center justify-between px-6 py-5 text-left gap-4 focus:outline-none focus-visible:ring-2 focus-visible:ring-red-500 focus-visible:ring-inset rounded-2xl"
        aria-expanded={open}
        aria-controls={`faq-answer-${index}`}
        id={`faq-question-${index}`}
      >
        <span
          className="text-sm sm:text-base font-medium text-white leading-snug"
          style={{ fontFamily: "Inter, sans-serif" }}
        >
          {item.q}
        </span>
        <motion.div
          animate={{ rotate: open ? 180 : 0 }}
          transition={{ duration: 0.3, ease: "easeInOut" }}
          className="shrink-0"
          aria-hidden="true"
        >
          <ChevronDown
            size={18}
            className={open ? "text-red-400" : "text-[#A1A1AA]"}
          />
        </motion.div>
      </button>

      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            id={`faq-answer-${index}`}
            role="region"
            aria-labelledby={`faq-question-${index}`}
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
            style={{ overflow: "hidden" }}
          >
            <div className="px-6 pb-5">
              <div className="h-px w-full mb-4" style={{ background: "rgba(239,68,68,0.15)" }} />
              <p
                className="text-sm text-[#A1A1AA] leading-relaxed"
                style={{ fontFamily: "Inter, sans-serif" }}
              >
                {item.a}
              </p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}

export default function FAQ() {
  const [openIdx, setOpenIdx] = useState(null);
  const titleRef = useRef(null);
  const titleInView = useInView(titleRef, { once: true, margin: "-100px" });

  const toggle = (i) => setOpenIdx(openIdx === i ? null : i);

  return (
    <section
      id="faq"
      className="relative py-28 overflow-hidden"
      style={{ background: "#0B0B0B" }}
      aria-label="Frequently asked questions"
    >
      {/* Glow */}
      <div
        className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[600px] h-[600px] rounded-full pointer-events-none"
        style={{
          background: "radial-gradient(circle, rgba(239,68,68,0.04) 0%, transparent 70%)",
          filter: "blur(80px)",
        }}
        aria-hidden="true"
      />

      <div className="max-w-3xl mx-auto px-6">
        {/* Header */}
        <div ref={titleRef} className="text-center mb-14">
          <motion.div
            initial={{ opacity: 0, scale: 0.8 }}
            animate={titleInView ? { opacity: 1, scale: 1 } : {}}
            transition={{ duration: 0.5 }}
            className="inline-flex items-center gap-2 mb-4"
          >
            <HelpCircle size={16} className="text-red-400" aria-hidden="true" />
            <span
              className="text-xs font-semibold tracking-widest uppercase text-red-400"
              style={{ fontFamily: "Inter, sans-serif" }}
            >
              FAQ
            </span>
          </motion.div>
          <motion.h2
            initial={{ opacity: 0, y: 24 }}
            animate={titleInView ? { opacity: 1, y: 0 } : {}}
            transition={{ duration: 0.6, delay: 0.1 }}
            className="text-3xl sm:text-4xl md:text-5xl font-bold text-white"
            style={{ fontFamily: "Poppins, sans-serif" }}
          >
            Frequently Asked{" "}
            <span
              className="text-transparent bg-clip-text"
              style={{ backgroundImage: "linear-gradient(135deg, #EF4444, #F97316)" }}
            >
              Questions
            </span>
          </motion.h2>
        </div>

        {/* Accordion */}
        <div className="flex flex-col gap-3" role="list">
          {faqs.map((item, i) => (
            <FAQItem
              key={i}
              item={item}
              index={i}
              open={openIdx === i}
              onToggle={() => toggle(i)}
            />
          ))}
        </div>
      </div>
    </section>
  );
}