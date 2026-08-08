import { useEffect, useState } from "react";
import { motion, useMotionValue, useSpring } from "framer-motion";

export default function CursorGlow() {
  const [visible, setVisible] = useState(false);
  const mouseX = useMotionValue(0);
  const mouseY = useMotionValue(0);

  const springX = useSpring(mouseX, { stiffness: 80, damping: 18 });
  const springY = useSpring(mouseY, { stiffness: 80, damping: 18 });

  useEffect(() => {
    const prefersReduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (prefersReduced) return;

    const handleMove = (e) => {
      mouseX.set(e.clientX);
      mouseY.set(e.clientY);
      if (!visible) setVisible(true);
    };
    const handleLeave = () => setVisible(false);
    const handleEnter = () => setVisible(true);

    window.addEventListener("mousemove", handleMove);
    document.addEventListener("mouseleave", handleLeave);
    document.addEventListener("mouseenter", handleEnter);

    return () => {
      window.removeEventListener("mousemove", handleMove);
      document.removeEventListener("mouseleave", handleLeave);
      document.removeEventListener("mouseenter", handleEnter);
    };
  }, [mouseX, mouseY, visible]);

  return (
    <>
      {/* Large glow orb - follows with spring */}
      <motion.div
        className="pointer-events-none fixed z-[9998] rounded-full"
        style={{
          x: springX,
          y: springY,
          translateX: "-50%",
          translateY: "-50%",
          width: 380,
          height: 380,
          background:
            "radial-gradient(circle, rgba(239,68,68,0.12) 0%, rgba(249,115,22,0.06) 40%, transparent 70%)",
          opacity: visible ? 1 : 0,
          willChange: "transform",
        }}
        aria-hidden="true"
      />
      {/* Small cursor dot */}
      <motion.div
        className="pointer-events-none fixed z-[9999] rounded-full"
        style={{
          x: mouseX,
          y: mouseY,
          translateX: "-50%",
          translateY: "-50%",
          width: 8,
          height: 8,
          background: "linear-gradient(135deg, #EF4444, #F97316)",
          opacity: visible ? 1 : 0,
          willChange: "transform",
          boxShadow: "0 0 12px rgba(239,68,68,0.8)",
        }}
        aria-hidden="true"
      />
    </>
  );
}