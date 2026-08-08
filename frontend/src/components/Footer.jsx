import { useRef } from "react";
import { motion, useInView } from "framer-motion";
import { Globe2, BookOpen, Mail, ExternalLink } from "lucide-react";
import {
  FaGithub,
  FaTwitter,
  FaInstagram,
  FaLinkedin,
} from "react-icons/fa";

const sections = [
  {
    title: "Project",
    links: [
      { label: "About", href: "#home" },
      { label: "Features", href: "#features" },
      { label: "FAQ", href: "#faq" },
      { label: "Contact", href: "#contact" },
    ],
  },
  {
  title: "Resources",
  links: [
    { label: "Documentation", href: "#", icon: BookOpen },
    { label: "GitHub", href: "#", icon: FaGithub },
    { label: "Research Paper", href: "#" },
    { label: "Changelog", href: "#" },
  ],
},
{
  title: "Connect",
  links: [
    { label: "GitHub", href: "https://github.com/bharath13925", icon: FaGithub },
    { label: "LinkedIn", href: "https://www.linkedin.com/in/bandi-bharath-a3a97b2a3/", icon: FaLinkedin },
    { label: "Instagram", href: "https://www.instagram.com/bharath_13925/", icon: FaInstagram },
    { label: "Twitter", href: "https://x.com/bharath13925", icon: FaTwitter },
    { label: "Email Us", href: "mailto:hello@geotemporal.ai", icon: Mail },
  ],
},
];

export default function Footer() {
  const ref = useRef(null);
  const inView = useInView(ref, { once: true, margin: "-80px" });

  const stagger = {
    hidden: {},
    show: { transition: { staggerChildren: 0.08 } },
  };
  const fadeUp = {
    hidden: { opacity: 0, y: 30 },
    show: { opacity: 1, y: 0, transition: { duration: 0.55, ease: [0.16, 1, 0.3, 1] } },
  };

  // Social links for the brand section icons
  const socialLinks = [
    { url: "https://github.com/bharath13925", label: "GitHub", icon: FaGithub },
    { url: "https://www.linkedin.com/in/bandi-bharath-a3a97b2a3/", label: "LinkedIn", icon: FaLinkedin },
    { url: "https://www.instagram.com/bharath_13925/", label: "Instagram", icon: FaInstagram },
    { url: "https://x.com/bharath13925", label: "Twitter", icon: FaTwitter },
  ];

  return (
    <footer
      ref={ref}
      className="relative overflow-hidden"
      style={{
        background: "#050505",
        borderTop: "1px solid rgba(255,255,255,0.06)",
      }}
      aria-label="Footer"
    >
      {/* Background glow */}
      <div
        className="absolute top-0 left-1/2 -translate-x-1/2 w-[800px] h-[1px]"
        style={{
          background: "linear-gradient(90deg, transparent, rgba(239,68,68,0.4), rgba(249,115,22,0.4), transparent)",
        }}
        aria-hidden="true"
      />
      <div
        className="absolute top-0 left-1/2 -translate-x-1/2 w-[400px] h-40 pointer-events-none"
        style={{
          background: "radial-gradient(ellipse at top, rgba(239,68,68,0.06) 0%, transparent 70%)",
          filter: "blur(30px)",
        }}
        aria-hidden="true"
      />

      <motion.div
        variants={stagger}
        initial="hidden"
        animate={inView ? "show" : "hidden"}
        className="max-w-7xl mx-auto px-6 py-16"
      >
        {/* Top row */}
        <div className="grid grid-cols-1 lg:grid-cols-4 gap-12 mb-12">
          {/* Brand */}
          <motion.div variants={fadeUp} className="lg:col-span-1">
            <a
              href="#home"
              className="flex items-center gap-2.5 mb-5 group w-fit cursor-pointer"
              aria-label="GeoTemporal AI home"
              onClick={() => document.querySelector("#home")?.scrollIntoView({ behavior: "smooth" })}
            >
              <div className="relative w-8 h-8">
                <div className="absolute inset-0 rounded-lg bg-gradient-to-br from-red-500 to-orange-500" />
                <Globe2 size={16} className="absolute inset-0 m-auto text-white" />
                <div className="absolute inset-0 rounded-lg bg-gradient-to-br from-red-500 to-orange-500 blur-md opacity-40 group-hover:opacity-60 transition-opacity" />
              </div>
              <span className="font-bold text-base text-white" style={{ fontFamily: "Poppins, sans-serif" }}>
                Geo<span className="text-transparent bg-clip-text bg-gradient-to-r from-red-400 to-orange-400">Temporal</span>
                <span className="text-[#A1A1AA] font-light"> AI</span>
              </span>
            </a>
            <p
              className="text-sm text-[#A1A1AA] leading-relaxed max-w-[240px]"
              style={{ fontFamily: "Inter, sans-serif" }}
            >
              Explainable multi-temporal land use change detection powered by satellite imagery and deep learning.
            </p>
            <div className="flex items-center gap-3 mt-5">
              {socialLinks.map((social, i) => (
                <a
                  key={i}
                  href={social.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-9 h-9 rounded-xl flex items-center justify-center text-[#A1A1AA] hover:text-white transition-all duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-red-500 cursor-pointer"
                  style={{
                    background: "rgba(255,255,255,0.04)",
                    border: "1px solid rgba(255,255,255,0.08)",
                  }}
                  aria-label={social.label}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.background = "rgba(239,68,68,0.1)";
                    e.currentTarget.style.borderColor = "rgba(239,68,68,0.25)";
                    e.currentTarget.style.color = "#EF4444";
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.background = "rgba(255,255,255,0.04)";
                    e.currentTarget.style.borderColor = "rgba(255,255,255,0.08)";
                    e.currentTarget.style.color = "#A1A1AA";
                  }}
                >
                  <social.icon size={15} aria-hidden="true" />
                </a>
              ))}
            </div>
          </motion.div>

          {/* Link sections */}
          {sections.map((section) => (
            <motion.div key={section.title} variants={fadeUp}>
              <h3
                className="text-xs font-semibold tracking-widest uppercase text-white mb-4"
                style={{ fontFamily: "Inter, sans-serif" }}
              >
                {section.title}
              </h3>
              <ul className="flex flex-col gap-2.5" role="list">
                {section.links.map(({ label, href, icon: Icon }) => (
                  <li key={label}>
                    <a
                      href={href}
                      className="flex items-center gap-1.5 text-sm text-[#A1A1AA] hover:text-white transition-colors duration-200 group focus:outline-none focus-visible:ring-2 focus-visible:ring-red-500 rounded cursor-pointer"
                      style={{ fontFamily: "Inter, sans-serif" }}
                      onClick={href.startsWith("#") ? (e) => {
                        e.preventDefault();
                        document.querySelector(href)?.scrollIntoView({ behavior: "smooth" });
                      } : undefined}
                      target={!href.startsWith("#") && href !== "mailto:hello@geotemporal.ai" ? "_blank" : undefined}
                      rel={!href.startsWith("#") && href !== "mailto:hello@geotemporal.ai" ? "noopener noreferrer" : undefined}
                    >
                      {Icon && <Icon size={13} className="shrink-0 text-[#555] group-hover:text-red-400 transition-colors" aria-hidden="true" />}
                      {label}
                      {!href.startsWith("#") && href !== "mailto:hello@geotemporal.ai" && (
                        <ExternalLink size={10} className="opacity-0 group-hover:opacity-60 transition-opacity ml-0.5" aria-hidden="true" />
                      )}
                    </a>
                  </li>
                ))}
              </ul>
            </motion.div>
          ))}
        </div>

        {/* Bottom bar */}
        <motion.div
          variants={fadeUp}
          className="flex flex-col sm:flex-row items-center justify-between gap-4 pt-8"
          style={{ borderTop: "1px solid rgba(255,255,255,0.06)" }}
        >
          <p
            className="text-xs text-[#555]"
            style={{ fontFamily: "Inter, sans-serif" }}
          >
            © {new Date().getFullYear()} GeoTemporal AI. Built with Siamese CNN & U-Net deep learning.
          </p>
          <div className="flex items-center gap-5">
            {["Privacy Policy", "Terms of Use", "Licenses"].map((item) => (
              <a
                key={item}
                href="#"
                className="text-xs text-[#555] hover:text-[#A1A1AA] transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-red-500 rounded cursor-pointer"
                style={{ fontFamily: "Inter, sans-serif" }}
              >
                {item}
              </a>
            ))}
          </div>
        </motion.div>
      </motion.div>
    </footer>
  );
}