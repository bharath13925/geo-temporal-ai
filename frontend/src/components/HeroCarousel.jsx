import { useEffect, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import useParallax from "../hooks/useParallax";

// Hero slide data using Unsplash-compatible SVG placeholders
// Replace src values with actual hero-1.png, hero-2.png, hero-3.png
const slides = [
  {
    id: 0,
    label: "Global Earth Intelligence Visualization",
    // Real: "/assets/hero-1.png"
    gradient: "radial-gradient(ellipse at center, #1a0505 0%, #050505 60%, #0d0505 100%)",
    svgPattern: (
      <svg className="absolute inset-0 w-full h-full" viewBox="0 0 1400 800" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        <defs>
          <radialGradient id="g1" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#EF4444" stopOpacity="0.08" />
            <stop offset="100%" stopColor="#050505" stopOpacity="0" />
          </radialGradient>
          <radialGradient id="g1b" cx="30%" cy="40%" r="40%">
            <stop offset="0%" stopColor="#F97316" stopOpacity="0.07" />
            <stop offset="100%" stopColor="transparent" stopOpacity="0" />
          </radialGradient>
        </defs>
        <rect width="1400" height="800" fill="#050505" />
        <ellipse cx="700" cy="400" rx="500" ry="380" fill="none" stroke="rgba(239,68,68,0.15)" strokeWidth="1" />
        <ellipse cx="700" cy="400" rx="380" ry="280" fill="none" stroke="rgba(239,68,68,0.1)" strokeWidth="0.5" />
        <ellipse cx="700" cy="400" rx="260" ry="190" fill="none" stroke="rgba(249,115,22,0.1)" strokeWidth="0.5" />
        <rect width="1400" height="800" fill="url(#g1)" />
        <rect width="1400" height="800" fill="url(#g1b)" />
        {/* Grid lines */}
        {Array.from({length:18}).map((_,i)=>(
          <line key={`v${i}`} x1={i*80} y1="0" x2={i*80} y2="800" stroke="rgba(255,255,255,0.025)" strokeWidth="0.5"/>
        ))}
        {Array.from({length:11}).map((_,i)=>(
          <line key={`h${i}`} x1="0" y1={i*80} x2="1400" y2={i*80} stroke="rgba(255,255,255,0.025)" strokeWidth="0.5"/>
        ))}
        {/* Data points */}
        {[[200,300],[450,220],[700,350],[900,280],[1100,320],[350,500],[600,450],[850,480],[1050,200],[150,600],[750,580],[1200,440]].map(([x,y],i)=>(
          <g key={i}>
            <circle cx={x} cy={y} r="3" fill={i%2===0?"#EF4444":"#F97316"} opacity="0.9"/>
            <circle cx={x} cy={y} r="8" fill="none" stroke={i%2===0?"rgba(239,68,68,0.4)":"rgba(249,115,22,0.4)"} strokeWidth="1"/>
            <circle cx={x} cy={y} r="16" fill="none" stroke={i%2===0?"rgba(239,68,68,0.15)":"rgba(249,115,22,0.15)"} strokeWidth="0.5"/>
          </g>
        ))}
        {/* Connection lines */}
        <line x1="200" y1="300" x2="450" y2="220" stroke="rgba(239,68,68,0.2)" strokeWidth="0.5"/>
        <line x1="450" y1="220" x2="700" y2="350" stroke="rgba(239,68,68,0.2)" strokeWidth="0.5"/>
        <line x1="700" y1="350" x2="900" y2="280" stroke="rgba(249,115,22,0.2)" strokeWidth="0.5"/>
        <line x1="900" y1="280" x2="1100" y2="320" stroke="rgba(249,115,22,0.2)" strokeWidth="0.5"/>
        <line x1="350" y1="500" x2="600" y2="450" stroke="rgba(239,68,68,0.15)" strokeWidth="0.5"/>
        <line x1="600" y1="450" x2="850" y2="480" stroke="rgba(239,68,68,0.15)" strokeWidth="0.5"/>
      </svg>
    ),
  },
  {
    id: 1,
    label: "Satellite Earth Observation",
    gradient: "radial-gradient(ellipse at 60% 40%, #060b1a 0%, #050505 70%)",
    svgPattern: (
      <svg className="absolute inset-0 w-full h-full" viewBox="0 0 1400 800" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        <defs>
          <radialGradient id="earth" cx="55%" cy="48%" r="30%">
            <stop offset="0%" stopColor="#1a3a5c" stopOpacity="0.9"/>
            <stop offset="40%" stopColor="#0d2040" stopOpacity="0.7"/>
            <stop offset="100%" stopColor="#050505" stopOpacity="0"/>
          </radialGradient>
          <radialGradient id="atm" cx="55%" cy="48%" r="33%">
            <stop offset="85%" stopColor="transparent"/>
            <stop offset="100%" stopColor="rgba(100,180,255,0.06)"/>
          </radialGradient>
        </defs>
        <rect width="1400" height="800" fill="#050508"/>
        {/* Stars */}
        {Array.from({length:80}).map((_,i)=>(
          <circle key={i} cx={Math.sin(i*137.5)*700+700} cy={Math.cos(i*137.5)*400+400} r={Math.random()*1.2+0.3} fill="white" opacity={0.3+Math.random()*0.5}/>
        ))}
        {/* Earth sphere */}
        <circle cx="770" cy="380" r="240" fill="url(#earth)"/>
        <circle cx="770" cy="380" r="252" fill="url(#atm)"/>
        <circle cx="770" cy="380" r="240" fill="none" stroke="rgba(100,200,255,0.08)" strokeWidth="1"/>
        {/* Orbit rings */}
        <ellipse cx="770" cy="380" rx="350" ry="80" fill="none" stroke="rgba(239,68,68,0.15)" strokeWidth="1" transform="rotate(-20 770 380)"/>
        <ellipse cx="770" cy="380" rx="420" ry="110" fill="none" stroke="rgba(249,115,22,0.1)" strokeWidth="0.8" transform="rotate(15 770 380)"/>
        {/* Satellite nodes */}
        {[[420,280],[980,250],[600,160],[1050,480]].map(([x,y],i)=>(
          <g key={i}>
            <rect x={x-6} y={y-3} width="12" height="6" fill="#A1A1AA" rx="1"/>
            <rect x={x-14} y={y-1} width="8" height="2" fill="#EF4444" opacity="0.8"/>
            <rect x={x+6} y={y-1} width="8" height="2" fill="#EF4444" opacity="0.8"/>
            <circle cx={x} cy={y} r="12" fill="none" stroke="rgba(239,68,68,0.3)" strokeWidth="0.8"/>
          </g>
        ))}
        {/* Data beams */}
        <line x1="770" y1="380" x2="420" y2="280" stroke="rgba(239,68,68,0.2)" strokeWidth="0.6"/>
        <line x1="770" y1="380" x2="980" y2="250" stroke="rgba(249,115,22,0.2)" strokeWidth="0.6"/>
        <line x1="770" y1="380" x2="600" y2="160" stroke="rgba(239,68,68,0.15)" strokeWidth="0.6"/>
      </svg>
    ),
  },
  {
    id: 2,
    label: "Land Use Change Monitoring",
    gradient: "radial-gradient(ellipse at 50% 60%, #0a1205 0%, #050505 70%)",
    svgPattern: (
      <svg className="absolute inset-0 w-full h-full" viewBox="0 0 1400 800" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        <defs>
          <pattern id="sat" x="0" y="0" width="100" height="100" patternUnits="userSpaceOnUse">
            <rect width="100" height="100" fill="#050505"/>
            <rect x="0" y="0" width="50" height="50" fill="rgba(34,85,34,0.25)"/>
            <rect x="50" y="0" width="50" height="50" fill="rgba(180,140,60,0.2)"/>
            <rect x="0" y="50" width="50" height="50" fill="rgba(20,50,100,0.2)"/>
            <rect x="50" y="50" width="50" height="50" fill="rgba(120,80,40,0.18)"/>
          </pattern>
        </defs>
        <rect width="1400" height="800" fill="url(#sat)"/>
        <rect width="1400" height="800" fill="rgba(5,5,5,0.55)"/>
        {/* Change detection boundaries */}
        <rect x="200" y="150" width="280" height="180" fill="none" stroke="#EF4444" strokeWidth="1.5" strokeDasharray="8 4" opacity="0.7"/>
        <rect x="550" y="250" width="220" height="200" fill="none" stroke="#F97316" strokeWidth="1.5" strokeDasharray="8 4" opacity="0.6"/>
        <rect x="850" y="120" width="300" height="250" fill="none" stroke="#EF4444" strokeWidth="1.5" strokeDasharray="8 4" opacity="0.65"/>
        <rect x="300" y="430" width="350" height="220" fill="none" stroke="#F97316" strokeWidth="1.5" strokeDasharray="8 4" opacity="0.55"/>
        {/* Labels */}
        {[["Forest Loss",220,145],["Urban Exp.",580,245],["Agri Change",880,115],["Water Body",330,425]].map(([label,x,y],i)=>(
          <text key={i} x={x} y={y} fill={i%2===0?"#EF4444":"#F97316"} fontSize="10" fontFamily="monospace" opacity="0.9">{label}</text>
        ))}
        {/* Corner markers */}
        {[[200,150],[480,150],[200,330],[480,330]].map(([x,y],i)=>(
          <g key={i}>
            <circle cx={x} cy={y} r="4" fill="#EF4444" opacity="0.8"/>
          </g>
        ))}
        {/* Grid scan lines */}
        {Array.from({length:6}).map((_,i)=>(
          <line key={i} x1="0" y1={120+i*110} x2="1400" y2={120+i*110} stroke="rgba(239,68,68,0.06)" strokeWidth="0.5"/>
        ))}
        <rect width="1400" height="800" fill="rgba(5,5,5,0.2)"/>
      </svg>
    ),
  },
];

export default function HeroCarousel({ className = "" }) {
  const [current, setCurrent] = useState(0);
  const [prev, setPrev] = useState(null);
  const timerRef = useRef(null);
  const parallaxY = useParallax(0.2);

  const goTo = (idx) => {
    setPrev(current);
    setCurrent(idx);
  };

  useEffect(() => {
    timerRef.current = setInterval(() => {
      setCurrent((c) => {
        setPrev(c);
        return (c + 1) % slides.length;
      });
    }, 3000);
    return () => clearInterval(timerRef.current);
  }, []);

  return (
    <div
      className={`absolute inset-0 overflow-hidden ${className}`}
      aria-label="Hero image carousel"
      role="img"
      aria-roledescription="carousel"
    >
      {slides.map((slide, idx) => (
        <motion.div
          key={slide.id}
          className="absolute inset-0"
          initial={false}
          animate={{
            opacity: idx === current ? 1 : 0,
            filter: idx === current ? "blur(0px)" : "blur(8px)",
            scale: idx === current ? 1.04 : 1,
          }}
          transition={{
            opacity: { duration: 1.4, ease: "easeInOut" },
            filter: { duration: 1.2, ease: "easeOut" },
            scale: { duration: 6, ease: "linear" },
          }}
          style={{
            background: slide.gradient,
            willChange: "opacity, transform, filter",
            transform: `translateY(${parallaxY * 0.5}px)`,
          }}
          aria-hidden={idx !== current}
        >
          {slide.svgPattern}
        </motion.div>
      ))}

      {/* Cinematic overlay */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            "linear-gradient(180deg, rgba(5,5,5,0.35) 0%, rgba(5,5,5,0.15) 40%, rgba(5,5,5,0.65) 100%)",
        }}
      />
      {/* Vignette */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            "radial-gradient(ellipse at center, transparent 40%, rgba(5,5,5,0.7) 100%)",
        }}
      />

      {/* Slide indicators */}
      <div
        className="absolute bottom-8 left-1/2 -translate-x-1/2 flex gap-2 z-10"
        role="tablist"
        aria-label="Carousel navigation"
      >
        {slides.map((_, idx) => (
          <button
            key={idx}
            onClick={() => goTo(idx)}
            role="tab"
            aria-selected={idx === current}
            aria-label={`Slide ${idx + 1}: ${slides[idx].label}`}
            className="focus:outline-none focus-visible:ring-2 focus-visible:ring-red-500 rounded-full cursor-pointer"
          >
            <motion.div
              animate={{
                width: idx === current ? 28 : 8,
                opacity: idx === current ? 1 : 0.4,
              }}
              transition={{ duration: 0.3 }}
              className="h-2 rounded-full"
              style={{
                background:
                  idx === current
                    ? "linear-gradient(90deg,#EF4444,#F97316)"
                    : "rgba(255,255,255,0.4)",
              }}
            />
          </button>
        ))}
      </div>
    </div>
  );
}