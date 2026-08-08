import { useEffect, useRef, useState } from "react";
import { motion, useInView } from "framer-motion";
import { ArrowDown, ChevronDown, Satellite, Brain, TrendingUp } from "lucide-react";
import HeroCarousel from "./HeroCarousel";

// Animated counter hook
function useCounter(target, duration = 2000, start = false) {
  const [val, setVal] = useState(0);
  useEffect(() => {
    if (!start) return;
    const isFloat = String(target).includes(".");
    const startTime = performance.now();
    const tick = (now) => {
      const progress = Math.min((now - startTime) / duration, 1);
      const eased = 1 - Math.pow(1 - progress, 3);
      setVal(isFloat ? (eased * target).toFixed(1) : Math.floor(eased * target));
      if (progress < 1) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }, [target, duration, start]);
  return val;
}

const stats = [
  {
    icon: Satellite,
    prefix: "",
    value: 2017,
    suffix: "–2025",
    label: "Monitoring Period",
    float: false,
  },
  {
    icon: Brain,
    prefix: "",
    value: 95,
    suffix: "%",
    label: "Detection Confidence",
    float: false,
  },
  {
    icon: TrendingUp,
    prefix: "",
    value: "AI",
    suffix: " Powered",
    label: "Analysis Engine",
    static: true,
  },
];

function MagneticButton({ children, className = "", onClick }) {
  const [pos, setPos] = useState({ x: 0, y: 0 });
  const ref = useRef(null);
  const handleMove = (e) => {
    const rect = ref.current.getBoundingClientRect();
    setPos({
      x: (e.clientX - rect.left - rect.width / 2) * 0.3,
      y: (e.clientY - rect.top - rect.height / 2) * 0.3,
    });
  };
  return (
    <motion.div
      ref={ref}
      animate={{ x: pos.x, y: pos.y }}
      transition={{ type: "spring", stiffness: 180, damping: 14 }}
      onMouseMove={handleMove}
      onMouseLeave={() => setPos({ x: 0, y: 0 })}
      style={{ willChange: "transform" }}
    >
      <button onClick={onClick} className={className}>
        {children}
      </button>
    </motion.div>
  );
}

function StatCard({ stat, started }) {
  const count = useCounter(typeof stat.value === "number" ? stat.value : 0, 2200, started);
  const Icon = stat.icon;
  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={started ? { opacity: 1, y: 0 } : {}}
      transition={{ duration: 0.6, delay: 0.8 }}
      className="relative flex flex-col items-center gap-1.5 px-6 py-4 rounded-2xl group"
      style={{
        background: "rgba(255,255,255,0.03)",
        border: "1px solid rgba(255,255,255,0.07)",
        backdropFilter: "blur(12px)",
      }}
    >
      <Icon size={16} className="text-red-400 mb-0.5" aria-hidden="true" />
      <div
        className="text-2xl font-bold font-poppins text-transparent bg-clip-text bg-gradient-to-r from-red-400 via-red-300 to-orange-400"
        style={{ fontFamily: "Poppins, sans-serif" }}
      >
        {stat.static
          ? stat.value + stat.suffix
          : stat.prefix + count + stat.suffix}
      </div>
      <div
        className="text-xs text-[#A1A1AA] text-center"
        style={{ fontFamily: "Inter, sans-serif" }}
      >
        {stat.label}
      </div>
      {/* Glow on hover */}
      <div className="absolute inset-0 rounded-2xl opacity-0 group-hover:opacity-100 transition-opacity duration-500 pointer-events-none"
        style={{ boxShadow: "0 0 30px rgba(239,68,68,0.12) inset" }} />
    </motion.div>
  );
}

export default function Hero() {
  const ref = useRef(null);
  const inView = useInView(ref, { once: true });

  const scrollToFeatures = () => {
    document.querySelector("#features")?.scrollIntoView({ behavior: "smooth" });
  };

  const stagger = {
    hidden: {},
    show: { transition: { staggerChildren: 0.13 } },
  };
  const fadeUp = {
    hidden: { opacity: 0, y: 40, filter: "blur(8px)" },
    show: {
      opacity: 1,
      y: 0,
      filter: "blur(0px)",
      transition: { duration: 0.75, ease: [0.16, 1, 0.3, 1] },
    },
  };

  return (
    <section
      id="home"
      ref={ref}
      className="relative h-screen min-h-[680px] flex flex-col items-center justify-center overflow-hidden"
      aria-label="Hero section"
    >
      {/* Background carousel */}
      <HeroCarousel />

      {/* Noise overlay */}
      <div
        className="absolute inset-0 pointer-events-none z-[2] opacity-[0.025]"
        style={{
          backgroundImage:
            "url(\"data:image/svg+xml,%3Csvg viewBox='0 0 256 256' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='noise'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='4' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23noise)'/%3E%3C/svg%3E\")",
          backgroundSize: "256px",
        }}
        aria-hidden="true"
      />

      {/* Content */}
      <motion.div
        variants={stagger}
        initial="hidden"
        animate={inView ? "show" : "hidden"}
        className="relative z-[10] text-center max-w-5xl mx-auto px-6 flex flex-col items-center gap-6"
      >
        {/* Eyebrow badge */}
        <motion.div variants={fadeUp}>
          <span
            className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full text-xs font-semibold tracking-widest uppercase"
            style={{
              background: "rgba(239,68,68,0.1)",
              border: "1px solid rgba(239,68,68,0.25)",
              color: "#F97316",
              fontFamily: "Inter, sans-serif",
            }}
          >
            <span className="w-1.5 h-1.5 rounded-full bg-red-500 animate-pulse" />
            Explainable AI Platform
          </span>
        </motion.div>

        {/* Main heading */}
        <motion.h1
          variants={fadeUp}
          className="text-4xl sm:text-5xl md:text-6xl lg:text-7xl font-bold leading-[1.08] tracking-tight"
          style={{ fontFamily: "Poppins, sans-serif" }}
        >
          <span className="text-white">Explainable </span>
          <br className="hidden sm:block" />
          <span
            className="text-transparent bg-clip-text"
            style={{
              backgroundImage: "linear-gradient(135deg, #EF4444 0%, #dc3030 40%, #F97316 100%)",
            }}
          >
            Multi-Temporal
          </span>
          <br />
          <span className="text-white">Land Use Change</span>
          <br />
          <span
            className="text-transparent bg-clip-text"
            style={{
              backgroundImage: "linear-gradient(135deg, #F97316, #EF4444)",
            }}
          >
            Detection
          </span>
          <span className="text-white"> Powered by AI</span>
        </motion.h1>

        {/* Subtext */}
        <motion.p
          variants={fadeUp}
          className="text-base sm:text-lg text-[#A1A1AA] max-w-2xl leading-relaxed"
          style={{ fontFamily: "Inter, sans-serif" }}
        >
          Analyze satellite imagery from{" "}
          <span className="text-white font-medium">2017–2025</span> using Explainable AI,{" "}
          <span className="text-white font-medium">Siamese CNN</span>,{" "}
          <span className="text-white font-medium">U-Net</span> and Temporal Intelligence.
        </motion.p>

        {/* CTA Buttons */}
        <motion.div variants={fadeUp} className="flex flex-col sm:flex-row items-center gap-4">
          <MagneticButton
            onClick={() => document.querySelector("#contact")?.scrollIntoView({ behavior: "smooth" })}
            className="relative group px-8 py-3.5 rounded-xl text-sm font-semibold text-white overflow-hidden focus:outline-none focus-visible:ring-2 focus-visible:ring-red-500 focus-visible:ring-offset-2 focus-visible:ring-offset-black"
            aria-label="Get Started with GeoTemporal AI"
          >
            <div className="absolute inset-0 bg-gradient-to-r from-red-500 via-red-600 to-orange-500 transition-all duration-300 group-hover:opacity-90" />
            <div className="absolute inset-0 bg-gradient-to-r from-red-500 via-red-600 to-orange-500 blur-xl opacity-0 group-hover:opacity-50 transition-opacity duration-300" style={{ transform: "translateY(4px) scaleX(0.9)" }} />
            <span className="relative flex items-center gap-2" style={{ fontFamily: "Inter, sans-serif" }}>
              Get Started
              <ArrowDown size={15} />
            </span>
          </MagneticButton>

          <MagneticButton
            onClick={scrollToFeatures}
            className="relative group px-8 py-3.5 rounded-xl text-sm font-semibold text-white overflow-hidden focus:outline-none focus-visible:ring-2 focus-visible:ring-white/30 focus-visible:ring-offset-2 focus-visible:ring-offset-black"
            aria-label="Explore Features"
          >
            <div
              className="absolute inset-0 rounded-xl transition-all duration-300"
              style={{
                background: "rgba(255,255,255,0.04)",
                border: "1px solid rgba(255,255,255,0.12)",
              }}
            />
            <div className="absolute inset-0 rounded-xl opacity-0 group-hover:opacity-100 transition-opacity duration-300"
              style={{ background: "rgba(255,255,255,0.07)", border: "1px solid rgba(255,255,255,0.18)" }} />
            <span className="relative" style={{ fontFamily: "Inter, sans-serif" }}>
              Explore Features
            </span>
          </MagneticButton>
        </motion.div>

        {/* Stats */}
        <motion.div
          variants={fadeUp}
          className="grid grid-cols-1 sm:grid-cols-3 gap-3 w-full max-w-2xl"
        >
          {stats.map((stat) => (
            <StatCard key={stat.label} stat={stat} started={inView} />
          ))}
        </motion.div>
      </motion.div>

      {/* Scroll indicator */}
      <motion.div
        initial={{ opacity: 0, y: -10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 1.8, duration: 0.6 }}
        className="absolute bottom-10 left-1/2 -translate-x-1/2 z-10 flex flex-col items-center gap-2 cursor-pointer"
        onClick={scrollToFeatures}
        role="button"
        aria-label="Scroll to features"
        tabIndex={0}
        onKeyDown={(e) => e.key === "Enter" && scrollToFeatures()}
        style={{ willChange: "transform" }}
      >
        {/* Mouse icon */}
        <motion.div
          className="w-6 h-10 rounded-full border border-[rgba(255,255,255,0.25)] flex items-start justify-center pt-1.5"
          animate={{ borderColor: ["rgba(239,68,68,0.4)", "rgba(249,115,22,0.4)", "rgba(239,68,68,0.4)"] }}
          transition={{ duration: 2, repeat: Infinity }}
        >
          <motion.div
            className="w-1 h-2 rounded-full bg-gradient-to-b from-red-400 to-orange-400"
            animate={{ y: [0, 10, 0], opacity: [1, 0, 1] }}
            transition={{ duration: 1.6, repeat: Infinity, ease: "easeInOut" }}
          />
        </motion.div>
        <motion.div
          animate={{ y: [0, 4, 0] }}
          transition={{ duration: 1.2, repeat: Infinity, ease: "easeInOut" }}
        >
          <ChevronDown size={16} className="text-[#A1A1AA]" />
        </motion.div>
      </motion.div>
    </section>
  );
}