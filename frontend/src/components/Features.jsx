import { useRef, useState } from "react";
import { motion, useInView } from "framer-motion";
import {
  Satellite,
  Globe,
  Clock,
  Network,
  Layers,
  Brain,
  Maximize2,
  BarChart3,
} from "lucide-react";

const features = [
  {
    icon: Satellite,
    title: "Satellite Processing",
    desc: "Multi-spectral preprocessing pipeline for Sentinel-2 and Landsat imagery with atmospheric correction and cloud masking.",
    color: "#EF4444",
  },
  {
    icon: Globe,
    title: "Dynamic World Integration",
    desc: "Real-time integration with Google's Dynamic World dataset for continuous global land cover classification at 10m resolution.",
    color: "#F97316",
  },
  {
    icon: Clock,
    title: "Temporal Change Detection",
    desc: "Advanced bitemporal analysis across 8 years of satellite archives to identify statistically significant land-use transitions.",
    color: "#EF4444",
  },
  {
    icon: Network,
    title: "Siamese CNN",
    desc: "Dual-branch convolutional architecture trained on paired imagery for precise pixel-level change magnitude estimation.",
    color: "#F97316",
  },
  {
    icon: Layers,
    title: "U-Net Segmentation",
    desc: "Encoder-decoder network with skip connections for semantic segmentation of land cover classes at sub-meter scale.",
    color: "#EF4444",
  },
  {
    icon: Brain,
    title: "Explainable AI",
    desc: "SHAP and LIME-based attribution maps reveal which spectral bands and temporal features drive each prediction decision.",
    color: "#F97316",
  },
  {
    icon: Maximize2,
    title: "Spatial Refinement",
    desc: "CRF post-processing and morphological operations sharpen segment boundaries for enterprise-grade map accuracy.",
    color: "#EF4444",
  },
  {
    icon: BarChart3,
    title: "Fuzzy Confidence Scoring",
    desc: "Probabilistic confidence intervals quantify per-pixel uncertainty, enabling risk-aware decision support workflows.",
    color: "#F97316",
  },
];

function FeatureCard({ feature, index }) {
  const ref = useRef(null);
  const inView = useInView(ref, { once: true, margin: "-80px" });
  const [hovered, setHovered] = useState(false);
  const Icon = feature.icon;

  return (
    <motion.div
      ref={ref}
      initial={{ opacity: 0, y: 50 }}
      animate={inView ? { opacity: 1, y: 0 } : {}}
      transition={{ duration: 0.6, delay: (index % 4) * 0.1, ease: [0.16, 1, 0.3, 1] }}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      className="relative group cursor-default rounded-2xl p-6 overflow-hidden"
      style={{
        background: hovered ? "rgba(255,255,255,0.04)" : "rgba(255,255,255,0.025)",
        border: "1px solid rgba(255,255,255,0.07)",
        backdropFilter: "blur(16px)",
        willChange: "transform",
        transform: hovered ? "translateY(-4px)" : "translateY(0)",
        transition: "transform 0.35s cubic-bezier(0.16,1,0.3,1), background 0.3s, box-shadow 0.35s",
        boxShadow: hovered
          ? `0 20px 60px rgba(0,0,0,0.5), 0 0 30px ${feature.color}22`
          : "0 4px 20px rgba(0,0,0,0.3)",
      }}
      role="article"
      aria-label={feature.title}
    >
      {/* Rotating gradient border */}
      <motion.div
        className="absolute inset-0 rounded-2xl pointer-events-none"
        animate={hovered ? { opacity: 1 } : { opacity: 0 }}
        transition={{ duration: 0.4 }}
        style={{
          background: `linear-gradient(135deg, ${feature.color}20, transparent, ${feature.color}10)`,
          border: `1px solid ${feature.color}30`,
        }}
      />

      {/* Icon */}
      <div className="relative mb-5">
        <motion.div
          className="w-12 h-12 rounded-xl flex items-center justify-center"
          style={{
            background: `${feature.color}15`,
            border: `1px solid ${feature.color}25`,
          }}
          animate={hovered ? { scale: 1.08 } : { scale: 1 }}
          transition={{ duration: 0.3 }}
        >
          <Icon
            size={22}
            style={{ color: feature.color }}
            aria-hidden="true"
          />
        </motion.div>
        {/* Icon pulse */}
        <motion.div
          className="absolute inset-0 w-12 h-12 rounded-xl"
          animate={hovered ? {
            boxShadow: [`0 0 0 0 ${feature.color}40`, `0 0 0 16px ${feature.color}00`],
          } : {}}
          transition={{ duration: 1.2, repeat: hovered ? Infinity : 0 }}
        />
      </div>

      {/* Text */}
      <h3
        className="text-base font-semibold text-white mb-2.5 leading-snug"
        style={{ fontFamily: "Poppins, sans-serif" }}
      >
        {feature.title}
      </h3>
      <p
        className="text-sm text-[#A1A1AA] leading-relaxed"
        style={{ fontFamily: "Inter, sans-serif" }}
      >
        {feature.desc}
      </p>

      {/* Bottom glow line */}
      <motion.div
        className="absolute bottom-0 left-6 right-6 h-px rounded-full"
        animate={hovered ? { opacity: 1 } : { opacity: 0 }}
        transition={{ duration: 0.3 }}
        style={{
          background: `linear-gradient(90deg, transparent, ${feature.color}60, transparent)`,
        }}
      />

      {/* Shine on hover */}
      <motion.div
        className="absolute inset-0 rounded-2xl pointer-events-none"
        animate={hovered ? { opacity: 1 } : { opacity: 0 }}
        style={{
          background:
            "linear-gradient(135deg, rgba(255,255,255,0.04) 0%, transparent 50%)",
        }}
      />
    </motion.div>
  );
}

export default function Features() {
  const titleRef = useRef(null);
  const titleInView = useInView(titleRef, { once: true, margin: "-100px" });

  return (
    <section
      id="features"
      className="relative py-28 overflow-hidden"
      style={{ background: "#070707" }}
      aria-label="Features section"
    >
      {/* Background glow blobs */}
      <div
        className="absolute top-1/4 left-0 w-[500px] h-[500px] rounded-full pointer-events-none"
        style={{
          background: "radial-gradient(circle, rgba(239,68,68,0.05) 0%, transparent 70%)",
          filter: "blur(60px)",
        }}
        aria-hidden="true"
      />
      <div
        className="absolute bottom-1/4 right-0 w-[400px] h-[400px] rounded-full pointer-events-none"
        style={{
          background: "radial-gradient(circle, rgba(249,115,22,0.05) 0%, transparent 70%)",
          filter: "blur(60px)",
        }}
        aria-hidden="true"
      />

      <div className="max-w-7xl mx-auto px-6">
        {/* Section header */}
        <div ref={titleRef} className="text-center mb-16">
          <motion.p
            initial={{ opacity: 0, y: 16 }}
            animate={titleInView ? { opacity: 1, y: 0 } : {}}
            transition={{ duration: 0.5 }}
            className="text-xs font-semibold tracking-widest uppercase text-red-400 mb-3"
            style={{ fontFamily: "Inter, sans-serif" }}
          >
            Platform Capabilities
          </motion.p>
          <motion.h2
            initial={{ opacity: 0, y: 24 }}
            animate={titleInView ? { opacity: 1, y: 0 } : {}}
            transition={{ duration: 0.6, delay: 0.1 }}
            className="text-3xl sm:text-4xl md:text-5xl font-bold text-white mb-4"
            style={{ fontFamily: "Poppins, sans-serif" }}
          >
            Core AI{" "}
            <span
              className="text-transparent bg-clip-text"
              style={{
                backgroundImage: "linear-gradient(135deg, #EF4444, #F97316)",
              }}
            >
              Capabilities
            </span>
          </motion.h2>
          <motion.p
            initial={{ opacity: 0, y: 16 }}
            animate={titleInView ? { opacity: 1, y: 0 } : {}}
            transition={{ duration: 0.5, delay: 0.2 }}
            className="text-[#A1A1AA] text-base max-w-xl mx-auto"
            style={{ fontFamily: "Inter, sans-serif" }}
          >
            A vertically integrated geospatial AI stack — from raw satellite ingestion to explainable change maps.
          </motion.p>
        </div>

        {/* Cards grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {features.map((feature, index) => (
            <FeatureCard key={feature.title} feature={feature} index={index} />
          ))}
        </div>
      </div>
    </section>
  );
}