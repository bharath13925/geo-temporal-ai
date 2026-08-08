import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Menu, X, Globe2 } from "lucide-react";
import { useNavigate } from "react-router-dom";
import useScrollDirection from "../hooks/useScrollDirection";

const navLinks = [
  { label: "Home", href: "#home" },
  { label: "Features", href: "#features" },
  { label: "FAQ", href: "#faq" },
  { label: "Contact", href: "#contact" },
];

function MagneticButton({ children, className = "", onClick }) {
  const [pos, setPos] = useState({ x: 0, y: 0 });
  const handleMove = (e) => {
    const rect = e.currentTarget.getBoundingClientRect();
    setPos({
      x: (e.clientX - rect.left - rect.width / 2) * 0.25,
      y: (e.clientY - rect.top - rect.height / 2) * 0.25,
    });
  };
  const handleLeave = () => setPos({ x: 0, y: 0 });

  return (
    <motion.div
      animate={{ x: pos.x, y: pos.y }}
      transition={{ type: "spring", stiffness: 200, damping: 15 }}
      onMouseMove={handleMove}
      onMouseLeave={handleLeave}
      style={{ willChange: "transform" }}
      whileTap={{ scale: 0.95 }}
    >
      <button onClick={onClick} className={`${className} cursor-pointer`}>
        {children}
      </button>
    </motion.div>
  );
}

export default function Navbar() {
  const { direction, scrolled } = useScrollDirection(8);
  const [menuOpen, setMenuOpen] = useState(false);
  const [active, setActive] = useState("Home");
  const navigate = useNavigate();

  const handleNav = (label, href) => {
    setActive(label);
    setMenuOpen(false);
    const el = document.querySelector(href);
    if (el) el.scrollIntoView({ behavior: "smooth" });
  };

  const handleLogin = () => {
    setMenuOpen(false);
    navigate("/login");
  };

  const handleSignup = () => {
    setMenuOpen(false);
    navigate("/signup");
  };

  return (
    <motion.header
      animate={{ y: direction === "down" && !menuOpen ? -100 : 0 }}
      transition={{ duration: 0.3, ease: "easeInOut" }}
      className={`fixed top-0 left-0 right-0 z-[100] transition-all duration-500 ${
        scrolled
          ? "backdrop-blur-xl bg-[rgba(5,5,5,0.85)] border-b border-[rgba(255,255,255,0.06)] shadow-[0_4px_32px_rgba(0,0,0,0.6)]"
          : "bg-transparent"
      }`}
      style={{ willChange: "transform" }}
      role="banner"
    >
      <div className="max-w-7xl mx-auto px-6 py-4 flex items-center justify-between">
        {/* Logo */}
        <motion.button
          className="flex items-center gap-2.5 group focus:outline-none cursor-pointer"
          aria-label="GeoTemporal AI Home"
          onClick={() => handleNav("Home", "#home")}
          whileHover={{ scale: 1.02 }}
          whileTap={{ scale: 0.97 }}
        >
          <motion.div className="relative w-8 h-8" whileHover={{ rotate: 10 }}>
            <div className="absolute inset-0 rounded-lg bg-gradient-to-br from-red-500 to-orange-500 opacity-90 group-hover:opacity-100 transition-opacity" />
            <Globe2 size={18} className="absolute inset-0 m-auto text-white" />
            <div className="absolute inset-0 rounded-lg bg-gradient-to-br from-red-500 to-orange-500 blur-md opacity-40 group-hover:opacity-70 transition-opacity" />
          </motion.div>
          <span
            className="font-bold text-lg tracking-tight text-white"
            style={{ fontFamily: "Poppins, sans-serif" }}
          >
            Geo<span className="text-transparent bg-clip-text bg-gradient-to-r from-red-400 to-orange-400">Temporal</span>
            <span className="text-[#A1A1AA] font-light"> AI</span>
          </span>
        </motion.button>

        {/* Desktop Nav */}
        <nav
          className="hidden md:flex items-center gap-1"
          role="navigation"
          aria-label="Main navigation"
        >
          {navLinks.map(({ label, href }) => (
            <motion.button
              key={label}
              onClick={() => handleNav(label, href)}
              whileHover={{ y: -1 }}
              whileTap={{ scale: 0.95 }}
              className="relative px-4 py-2 text-sm font-medium text-[#A1A1AA] hover:text-white transition-colors duration-200 group focus:outline-none focus-visible:ring-2 focus-visible:ring-red-500 rounded-md cursor-pointer"
              aria-current={active === label ? "page" : undefined}
              style={{ fontFamily: "Inter, sans-serif" }}
            >
              {label}
              <span
                className={`absolute bottom-0 left-1/2 -translate-x-1/2 h-[2px] rounded-full bg-gradient-to-r from-red-500 to-orange-500 transition-all duration-300 ${
                  active === label ? "w-4/5 opacity-100" : "w-0 opacity-0 group-hover:w-3/5 group-hover:opacity-100"
                }`}
              />
            </motion.button>
          ))}
        </nav>

        {/* Desktop CTA — now navigate to /login and /signup */}
        <div className="hidden md:flex items-center gap-3">
          <MagneticButton
            onClick={handleLogin}
            className="text-sm font-medium text-[#A1A1AA] hover:text-white transition-colors px-4 py-2 rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-red-500"
          >
            <span style={{ fontFamily: "Inter, sans-serif" }}>Login</span>
          </MagneticButton>
          <MagneticButton
            onClick={handleSignup}
            className="relative text-sm font-semibold text-white px-5 py-2.5 rounded-xl overflow-hidden group focus:outline-none focus-visible:ring-2 focus-visible:ring-red-500"
          >
            <div className="absolute inset-0 bg-gradient-to-r from-red-500 to-orange-500 opacity-90 group-hover:opacity-100 transition-opacity" />
            <div className="absolute inset-0 bg-gradient-to-r from-red-500 to-orange-500 blur-md opacity-0 group-hover:opacity-60 transition-opacity" />
            <span className="relative" style={{ fontFamily: "Inter, sans-serif" }}>
              Sign Up
            </span>
          </MagneticButton>
        </div>

        {/* Hamburger — animated icon morph */}
        <motion.button
          className="md:hidden p-2 rounded-lg text-[#A1A1AA] hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-red-500 cursor-pointer"
          onClick={() => setMenuOpen(!menuOpen)}
          aria-label={menuOpen ? "Close menu" : "Open menu"}
          aria-expanded={menuOpen}
          whileTap={{ scale: 0.9 }}
        >
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={menuOpen ? "close" : "open"}
              initial={{ rotate: -90, opacity: 0 }}
              animate={{ rotate: 0, opacity: 1 }}
              exit={{ rotate: 90, opacity: 0 }}
              transition={{ duration: 0.2 }}
            >
              {menuOpen ? <X size={22} /> : <Menu size={22} />}
            </motion.div>
          </AnimatePresence>
        </motion.button>
      </div>

      {/* Mobile Menu */}
      <AnimatePresence>
        {menuOpen && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.3, ease: "easeInOut" }}
            className="md:hidden overflow-hidden backdrop-blur-xl bg-[rgba(5,5,5,0.95)] border-t border-[rgba(255,255,255,0.06)]"
          >
            <nav
              className="px-6 py-4 flex flex-col gap-1"
              role="navigation"
              aria-label="Mobile navigation"
            >
              {navLinks.map(({ label, href }, i) => (
                <motion.button
                  key={label}
                  onClick={() => handleNav(label, href)}
                  initial={{ opacity: 0, x: -10 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: i * 0.05 }}
                  whileTap={{ scale: 0.97 }}
                  className="text-left px-4 py-3 text-sm font-medium text-[#A1A1AA] hover:text-white hover:bg-[rgba(255,255,255,0.04)] rounded-lg transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-red-500 cursor-pointer"
                  style={{ fontFamily: "Inter, sans-serif" }}
                >
                  {label}
                </motion.button>
              ))}
              <div className="flex gap-3 pt-3 border-t border-[rgba(255,255,255,0.06)] mt-2">
                <motion.button
                  onClick={handleLogin}
                  whileTap={{ scale: 0.96 }}
                  className="flex-1 text-center py-2.5 text-sm font-medium text-[#A1A1AA] border border-[rgba(255,255,255,0.1)] rounded-xl hover:text-white hover:border-[rgba(255,255,255,0.2)] transition-all focus:outline-none cursor-pointer"
                  style={{ fontFamily: "Inter, sans-serif" }}
                >
                  Login
                </motion.button>
                <motion.button
                  onClick={handleSignup}
                  whileTap={{ scale: 0.96 }}
                  className="flex-1 text-center py-2.5 text-sm font-semibold text-white bg-gradient-to-r from-red-500 to-orange-500 rounded-xl focus:outline-none cursor-pointer"
                  style={{ fontFamily: "Inter, sans-serif" }}
                >
                  Sign Up
                </motion.button>
              </div>
            </nav>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.header>
  );
}