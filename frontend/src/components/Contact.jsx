import { useRef, useState } from "react";
import { motion, useInView } from "framer-motion";
import { Send, User, Mail, MessageSquare, CheckCircle2, Loader2 } from "lucide-react";
import AnimatedGrid from "./AnimatedGrid";
import FloatingParticles from "./FloatingParticles";

function InputField({ icon: Icon, label, name, type = "text", value, onChange, required, multiline }) {
  const [focused, setFocused] = useState(false);
  const Tag = multiline ? "textarea" : "input";

  return (
    <div className="relative group">
      <label
        htmlFor={name}
        className="block text-xs font-semibold tracking-wider uppercase mb-2"
        style={{ fontFamily: "Inter, sans-serif", color: focused ? "#EF4444" : "#A1A1AA", transition: "color 0.2s" }}
      >
        {label}
        {required && <span className="text-red-500 ml-1" aria-hidden="true">*</span>}
      </label>
      <div className="relative">
        <div
          className="absolute left-4 top-3.5 pointer-events-none transition-colors duration-200"
          style={{ color: focused ? "#EF4444" : "#A1A1AA" }}
          aria-hidden="true"
        >
          <Icon size={16} />
        </div>
        <Tag
          id={name}
          name={name}
          type={type}
          value={value}
          onChange={onChange}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          required={required}
          rows={multiline ? 5 : undefined}
          className="w-full pl-11 pr-4 py-3.5 rounded-xl text-sm text-white placeholder-[#555] resize-none focus:outline-none transition-all duration-200"
          style={{
            fontFamily: "Inter, sans-serif",
            background: focused ? "rgba(239,68,68,0.04)" : "rgba(255,255,255,0.03)",
            border: focused ? "1px solid rgba(239,68,68,0.35)" : "1px solid rgba(255,255,255,0.08)",
            boxShadow: focused ? "0 0 24px rgba(239,68,68,0.08)" : "none",
          }}
          placeholder={
            name === "name" ? "Your full name" :
            name === "email" ? "your@email.com" :
            "Describe your project or inquiry..."
          }
          aria-required={required}
        />
      </div>
    </div>
  );
}

export default function Contact() {
  const titleRef = useRef(null);
  const titleInView = useInView(titleRef, { once: true, margin: "-100px" });
  const [form, setForm] = useState({ name: "", email: "", message: "" });
  const [status, setStatus] = useState("idle"); // idle | sending | sent

  const handleChange = (e) => setForm({ ...form, [e.target.name]: e.target.value });

  const handleSubmit = async (e) => {
    e.preventDefault();
    setStatus("sending");
    // Simulate API call
    await new Promise((r) => setTimeout(r, 1800));
    setStatus("sent");
    setTimeout(() => {
      setForm({ name: "", email: "", message: "" });
      setStatus("idle");
    }, 3000);
  };

  return (
    <section
      id="contact"
      className="relative py-28 overflow-hidden"
      style={{ background: "#050505" }}
      aria-label="Contact section"
    >
      {/* Backgrounds */}
      <AnimatedGrid className="opacity-60" />
      <FloatingParticles />

      {/* Glow orbs */}
      <div
        className="absolute bottom-0 left-1/2 -translate-x-1/2 w-[700px] h-[300px] pointer-events-none"
        style={{
          background: "radial-gradient(ellipse at center, rgba(239,68,68,0.06) 0%, transparent 70%)",
          filter: "blur(60px)",
        }}
        aria-hidden="true"
      />

      <div className="relative z-10 max-w-2xl mx-auto px-6">
        {/* Header */}
        <div ref={titleRef} className="text-center mb-12">
          <motion.p
            initial={{ opacity: 0, y: 14 }}
            animate={titleInView ? { opacity: 1, y: 0 } : {}}
            transition={{ duration: 0.5 }}
            className="text-xs font-semibold tracking-widest uppercase text-red-400 mb-3"
            style={{ fontFamily: "Inter, sans-serif" }}
          >
            Get In Touch
          </motion.p>
          <motion.h2
            initial={{ opacity: 0, y: 24 }}
            animate={titleInView ? { opacity: 1, y: 0 } : {}}
            transition={{ duration: 0.6, delay: 0.1 }}
            className="text-3xl sm:text-4xl md:text-5xl font-bold text-white"
            style={{ fontFamily: "Poppins, sans-serif" }}
          >
            Start Your{" "}
            <span
              className="text-transparent bg-clip-text"
              style={{ backgroundImage: "linear-gradient(135deg, #EF4444, #F97316)" }}
            >
              Mission
            </span>
          </motion.h2>
          <motion.p
            initial={{ opacity: 0, y: 14 }}
            animate={titleInView ? { opacity: 1, y: 0 } : {}}
            transition={{ duration: 0.5, delay: 0.2 }}
            className="text-[#A1A1AA] text-sm mt-4 max-w-md mx-auto"
            style={{ fontFamily: "Inter, sans-serif" }}
          >
            Ready to operationalize geospatial AI? Tell us about your project and we'll be in touch within 24 hours.
          </motion.p>
        </div>

        {/* Glass card */}
        <motion.div
          initial={{ opacity: 0, y: 40 }}
          animate={titleInView ? { opacity: 1, y: 0 } : {}}
          transition={{ duration: 0.7, delay: 0.25 }}
          className="relative rounded-3xl p-8 sm:p-10 overflow-hidden"
          style={{
            background: "rgba(255,255,255,0.025)",
            border: "1px solid rgba(255,255,255,0.08)",
            backdropFilter: "blur(20px)",
            boxShadow: "0 32px 80px rgba(0,0,0,0.5)",
          }}
        >
          {/* Card inner glow */}
          <div
            className="absolute inset-0 rounded-3xl pointer-events-none"
            style={{
              background: "linear-gradient(135deg, rgba(239,68,68,0.04) 0%, transparent 60%)",
            }}
            aria-hidden="true"
          />

          <form onSubmit={handleSubmit} noValidate className="relative flex flex-col gap-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
              <InputField
                icon={User}
                label="Name"
                name="name"
                value={form.name}
                onChange={handleChange}
                required
              />
              <InputField
                icon={Mail}
                label="Email"
                name="email"
                type="email"
                value={form.email}
                onChange={handleChange}
                required
              />
            </div>
            <InputField
              icon={MessageSquare}
              label="Message"
              name="message"
              value={form.message}
              onChange={handleChange}
              required
              multiline
            />

            <motion.button
              type="submit"
              disabled={status !== "idle"}
              whileHover={status === "idle" ? { scale: 1.02 } : {}}
              whileTap={status === "idle" ? { scale: 0.98 } : {}}
              className="relative mt-2 w-full py-4 rounded-xl text-sm font-semibold text-white overflow-hidden flex items-center justify-center gap-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-red-400 focus-visible:ring-offset-2 focus-visible:ring-offset-black disabled:opacity-70 disabled:cursor-not-allowed"
              style={{
                background: status === "sent"
                  ? "linear-gradient(135deg, #22c55e, #16a34a)"
                  : "linear-gradient(135deg, #EF4444, #dc2626, #F97316)",
                transition: "background 0.4s",
                fontFamily: "Inter, sans-serif",
                willChange: "transform",
              }}
              aria-label={status === "sent" ? "Message sent" : "Send message"}
            >
              {/* Glow */}
              {status === "idle" && (
                <div
                  className="absolute inset-0 opacity-0 hover:opacity-40 transition-opacity"
                  style={{
                    background: "linear-gradient(135deg, #EF4444, #F97316)",
                    filter: "blur(16px)",
                    transform: "translateY(8px) scaleX(0.85)",
                  }}
                />
              )}
              <span className="relative flex items-center gap-2">
                {status === "idle" && <><Send size={15} aria-hidden="true" /> Send Message</>}
                {status === "sending" && <><Loader2 size={15} className="animate-spin" aria-hidden="true" /> Transmitting...</>}
                {status === "sent" && <><CheckCircle2 size={15} aria-hidden="true" /> Message Sent!</>}
              </span>
            </motion.button>
          </form>
        </motion.div>
      </div>
    </section>
  );
}