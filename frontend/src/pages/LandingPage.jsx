import { useEffect } from "react";
import Navbar from "../components/Navbar";
import Hero from "../components/Hero";
import Features from "../components/Features";
import FAQ from "../components/FAQ";
import Contact from "../components/Contact";
import Footer from "../components/Footer";
import ScrollProgress from "../components/ScrollProgress";
import CursorGlow from "../components/CursorGlow";
import useLenis from "../hooks/useLenis";

export default function LandingPage() {
  useLenis();

  // Prefers reduced motion: disable smooth scroll
  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (mq.matches) {
      document.documentElement.style.scrollBehavior = "auto";
    } else {
      document.documentElement.style.scrollBehavior = "smooth";
    }
  }, []);

  return (
    <div
      className="min-h-screen w-full"
      style={{ background: "#050505" }}
    >
      {/* Global effects */}
      <ScrollProgress />
      <CursorGlow />

      {/* Main layout */}
      <Navbar />
      <main id="main-content">
        <Hero />
        <Features />
        <FAQ />
        <Contact />
      </main>
      <Footer />
    </div>
  );
}