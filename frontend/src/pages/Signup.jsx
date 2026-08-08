import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import { User, Mail, Lock, Eye, EyeOff, Globe2, AlertCircle, CheckCircle2, Loader2 } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import AnimatedGrid from "../components/AnimatedGrid";
import FloatingParticles from "../components/FloatingParticles";

function GoogleIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
      <path fill="#4285F4" d="M17.64 9.2c0-.637-.057-1.251-.164-1.84H9v3.481h4.844c-.209 1.125-.843 2.078-1.796 2.716v2.259h2.908c1.702-1.567 2.684-3.875 2.684-6.615z"/>
      <path fill="#34A853" d="M9 18c2.43 0 4.467-.806 5.956-2.184l-2.908-2.259c-.806.54-1.837.86-3.048.86-2.344 0-4.328-1.584-5.036-3.711H.957v2.332A8.997 8.997 0 0 0 9 18z"/>
      <path fill="#FBBC05" d="M3.964 10.706A5.41 5.41 0 0 1 3.682 9c0-.593.102-1.17.282-1.706V4.962H.957A8.996 8.996 0 0 0 0 9c0 1.452.348 2.827.957 4.038l3.007-2.332z"/>
      <path fill="#EA4335" d="M9 3.58c1.321 0 2.508.454 3.44 1.345l2.582-2.58C13.463.891 11.426 0 9 0A8.997 8.997 0 0 0 .957 4.962L3.964 7.294C4.672 5.163 6.656 3.58 9 3.58z"/>
    </svg>
  );
}

// Password strength checker
function passwordStrength(pwd) {
  if (!pwd) return { score: 0, label: "", color: "" };
  let score = 0;
  if (pwd.length >= 8) score++;
  if (/[A-Z]/.test(pwd)) score++;
  if (/[0-9]/.test(pwd)) score++;
  if (/[^A-Za-z0-9]/.test(pwd)) score++;
  const map = [
    { label: "", color: "" },
    { label: "Weak", color: "#EF4444" },
    { label: "Fair", color: "#F97316" },
    { label: "Good", color: "#eab308" },
    { label: "Strong", color: "#22c55e" },
  ];
  return { score, ...map[score] };
}

function InputField({ icon: Icon, label, name, type = "text", value, onChange, required, placeholder, autoComplete, hint }) {
  const [focused, setFocused] = useState(false);
  const [showPwd, setShowPwd] = useState(false);
  const isPassword = type === "password";

  return (
    <div>
      <label htmlFor={name} className="block text-xs font-semibold tracking-wider uppercase mb-2"
        style={{ fontFamily: "Inter, sans-serif", color: focused ? "#EF4444" : "#A1A1AA", transition: "color 0.2s" }}>
        {label}{required && <span className="text-red-500 ml-1" aria-hidden="true">*</span>}
      </label>
      <div className="relative">
        <div className="absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none transition-colors" style={{ color: focused ? "#EF4444" : "#666" }}>
          <Icon size={16} aria-hidden="true" />
        </div>
        <input
          id={name} name={name} type={isPassword ? (showPwd ? "text" : "password") : type}
          value={value} onChange={onChange} required={required} autoComplete={autoComplete}
          onFocus={() => setFocused(true)} onBlur={() => setFocused(false)}
          placeholder={placeholder}
          className="w-full pl-11 pr-10 py-3.5 rounded-xl text-sm text-white placeholder-[#444] focus:outline-none transition-all duration-200"
          style={{
            fontFamily: "Inter, sans-serif",
            background: focused ? "rgba(239,68,68,0.04)" : "rgba(255,255,255,0.03)",
            border: focused ? "1px solid rgba(239,68,68,0.35)" : "1px solid rgba(255,255,255,0.08)",
          }}
          aria-required={required}
          aria-describedby={hint ? `${name}-hint` : undefined}
        />
        {isPassword && (
          <button type="button" onClick={() => setShowPwd(!showPwd)}
            className="absolute right-3.5 top-1/2 -translate-y-1/2 text-[#666] hover:text-[#A1A1AA] transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-red-500 rounded cursor-pointer"
            aria-label={showPwd ? "Hide password" : "Show password"}>
            {showPwd ? <EyeOff size={15} /> : <Eye size={15} />}
          </button>
        )}
      </div>
      {hint && <p id={`${name}-hint`} className="mt-1 text-xs text-[#555]" style={{ fontFamily: "Inter, sans-serif" }}>{hint}</p>}
    </div>
  );
}

export default function Signup() {
  const { signup, loginWithGoogle } = useAuth();
  const navigate = useNavigate();

  const [form, setForm] = useState({ name: "", email: "", password: "", confirmPassword: "" });
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState({});
  const [status, setStatus] = useState("idle");

  const strength = passwordStrength(form.password);

  const handleChange = (e) => {
    setForm({ ...form, [e.target.name]: e.target.value });
    setFieldErrors((prev) => ({ ...prev, [e.target.name]: "" }));
  };

  const validate = () => {
    const errs = {};
    if (!form.name.trim() || form.name.trim().length < 2) errs.name = "Name must be at least 2 characters.";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email)) errs.email = "Enter a valid email.";
    if (form.password.length < 6) errs.password = "Password must be at least 6 characters.";
    if (form.password !== form.confirmPassword) errs.confirmPassword = "Passwords do not match.";
    return errs;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    const errs = validate();
    if (Object.keys(errs).length > 0) { setFieldErrors(errs); return; }
    setStatus("loading");
    try {
      await signup({ name: form.name.trim(), email: form.email, password: form.password });
      navigate("/login", { replace: true });
    } catch (err) {
      setError(err.message);
      setStatus("idle");
    }
  };

  const handleGoogle = async () => {
    setError("");
    setStatus("google-loading");
    try {
      await loginWithGoogle();
      navigate("/dashboard", { replace: true });
    } catch (err) {
      if (err.message) setError(err.message);
      setStatus("idle");
    }
  };

  const fadeUp = { hidden: { opacity: 0, y: 24 }, show: { opacity: 1, y: 0 } };

  return (
    <div className="min-h-screen flex items-center justify-center relative overflow-hidden px-4 py-12"
      style={{ background: "#050505" }}>
      <AnimatedGrid className="opacity-50" />
      <FloatingParticles />

      <div className="absolute top-1/3 left-1/2 -translate-x-1/2 w-[600px] h-[400px] pointer-events-none"
        style={{ background: "radial-gradient(ellipse, rgba(249,115,22,0.06) 0%, transparent 70%)", filter: "blur(60px)" }}
        aria-hidden="true" />

      <motion.div initial="hidden" animate="show"
        variants={{ hidden: {}, show: { transition: { staggerChildren: 0.09 } } }}
        className="relative z-10 w-full max-w-md">

        {/* Logo */}
        <motion.div variants={fadeUp} className="text-center mb-8">
          <Link to="/" className="inline-flex items-center gap-2.5 group" aria-label="GeoTemporal AI home">
            <div className="relative w-9 h-9">
              <div className="absolute inset-0 rounded-xl bg-gradient-to-br from-red-500 to-orange-500" />
              <Globe2 size={18} className="absolute inset-0 m-auto text-white" />
              <div className="absolute inset-0 rounded-xl bg-gradient-to-br from-red-500 to-orange-500 blur-lg opacity-40" />
            </div>
            <span className="font-bold text-xl text-white" style={{ fontFamily: "Poppins, sans-serif" }}>
              Geo<span className="text-transparent bg-clip-text bg-gradient-to-r from-red-400 to-orange-400">Temporal</span>
              <span className="text-[#A1A1AA] font-light"> AI</span>
            </span>
          </Link>
          <p className="mt-3 text-[#A1A1AA] text-sm" style={{ fontFamily: "Inter, sans-serif" }}>Create your account</p>
        </motion.div>

        {/* Card */}
        <motion.div variants={fadeUp}
          className="rounded-3xl p-8 relative overflow-hidden"
          style={{ background: "rgba(255,255,255,0.025)", border: "1px solid rgba(255,255,255,0.08)", backdropFilter: "blur(20px)", boxShadow: "0 32px 80px rgba(0,0,0,0.6)" }}>
          <div className="absolute inset-0 rounded-3xl pointer-events-none"
            style={{ background: "linear-gradient(135deg, rgba(249,115,22,0.04) 0%, transparent 60%)" }} aria-hidden="true" />

          <form onSubmit={handleSubmit} noValidate className="relative flex flex-col gap-5">
            {/* Name */}
            <div>
              <InputField icon={User} label="Full Name" name="name" value={form.name} onChange={handleChange}
                required placeholder="Your full name" autoComplete="name" />
              {fieldErrors.name && <p className="mt-1 text-xs text-red-400" role="alert" style={{ fontFamily: "Inter, sans-serif" }}>{fieldErrors.name}</p>}
            </div>

            {/* Email */}
            <div>
              <InputField icon={Mail} label="Email" name="email" type="email" value={form.email} onChange={handleChange}
                required placeholder="your@email.com" autoComplete="email" />
              {fieldErrors.email && <p className="mt-1 text-xs text-red-400" role="alert" style={{ fontFamily: "Inter, sans-serif" }}>{fieldErrors.email}</p>}
            </div>

            {/* Password */}
            <div>
              <InputField icon={Lock} label="Password" name="password" type="password" value={form.password} onChange={handleChange}
                required placeholder="Min. 6 characters" autoComplete="new-password" />
              {/* Strength bar */}
              {form.password && (
                <div className="mt-2 flex items-center gap-2">
                  <div className="flex gap-1 flex-1">
                    {[1, 2, 3, 4].map((n) => (
                      <div key={n} className="h-1 flex-1 rounded-full transition-all duration-300"
                        style={{ background: n <= strength.score ? strength.color : "rgba(255,255,255,0.08)" }} />
                    ))}
                  </div>
                  <span className="text-xs shrink-0" style={{ color: strength.color, fontFamily: "Inter, sans-serif" }}>{strength.label}</span>
                </div>
              )}
              {fieldErrors.password && <p className="mt-1 text-xs text-red-400" role="alert" style={{ fontFamily: "Inter, sans-serif" }}>{fieldErrors.password}</p>}
            </div>

            {/* Confirm */}
            <div>
              <InputField icon={Lock} label="Confirm Password" name="confirmPassword" type="password"
                value={form.confirmPassword} onChange={handleChange} required
                placeholder="Re-enter password" autoComplete="new-password" />
              {form.confirmPassword && form.password === form.confirmPassword && (
                <p className="mt-1 text-xs text-green-400 flex items-center gap-1" style={{ fontFamily: "Inter, sans-serif" }}>
                  <CheckCircle2 size={12} aria-hidden="true" /> Passwords match
                </p>
              )}
              {fieldErrors.confirmPassword && <p className="mt-1 text-xs text-red-400" role="alert" style={{ fontFamily: "Inter, sans-serif" }}>{fieldErrors.confirmPassword}</p>}
            </div>

            {/* Global error */}
            {error && (
              <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }}
                className="flex items-start gap-2.5 px-4 py-3 rounded-xl text-sm"
                style={{ background: "rgba(239,68,68,0.08)", border: "1px solid rgba(239,68,68,0.2)", color: "#fca5a5" }}
                role="alert">
                <AlertCircle size={15} className="shrink-0 mt-0.5" aria-hidden="true" />
                <span style={{ fontFamily: "Inter, sans-serif" }}>{error}</span>
              </motion.div>
            )}

            {/* Submit */}
            <motion.button type="submit" disabled={status !== "idle"}
              whileHover={status === "idle" ? { scale: 1.015 } : {}}
              whileTap={status === "idle" ? { scale: 0.985 } : {}}
              className="relative w-full py-3.5 rounded-xl text-sm font-semibold text-white flex items-center justify-center gap-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-red-400 focus-visible:ring-offset-2 focus-visible:ring-offset-black disabled:opacity-60 disabled:cursor-not-allowed"
              style={{ background: "linear-gradient(135deg, #EF4444, #dc2626, #F97316)", fontFamily: "Inter, sans-serif", willChange: "transform" }}
              aria-label="Create account">
              {status === "loading"
                ? <><Loader2 size={15} className="animate-spin" aria-hidden="true" /> Creating account…</>
                : "Create Account"}
            </motion.button>

            {/* Divider */}
            <div className="flex items-center gap-3">
              <div className="flex-1 h-px" style={{ background: "rgba(255,255,255,0.07)" }} />
              <span className="text-xs text-[#555]" style={{ fontFamily: "Inter, sans-serif" }}>or</span>
              <div className="flex-1 h-px" style={{ background: "rgba(255,255,255,0.07)" }} />
            </div>

            {/* Google */}
            <motion.button type="button" onClick={handleGoogle} disabled={status !== "idle"}
              whileHover={status === "idle" ? { scale: 1.015 } : {}}
              whileTap={status === "idle" ? { scale: 0.985 } : {}}
              className="w-full py-3.5 rounded-xl text-sm font-medium text-white flex items-center justify-center gap-3 transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-white/20 disabled:opacity-60 disabled:cursor-not-allowed"
              style={{ background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.1)", fontFamily: "Inter, sans-serif", willChange: "transform" }}
              aria-label="Continue with Google">
              {status === "google-loading" ? <Loader2 size={15} className="animate-spin" aria-hidden="true" /> : <GoogleIcon />}
              Continue with Google
            </motion.button>
          </form>

          <p className="mt-6 text-center text-sm text-[#A1A1AA]" style={{ fontFamily: "Inter, sans-serif" }}>
            Already have an account?{" "}
            <Link to="/login" className="text-red-400 hover:text-red-300 font-medium transition-colors focus:outline-none focus-visible:underline">Log in</Link>
          </p>
        </motion.div>

        <motion.p variants={fadeUp} className="mt-6 text-center text-xs text-[#555]" style={{ fontFamily: "Inter, sans-serif" }}>
          <Link to="/" className="hover:text-[#A1A1AA] transition-colors">← Back to landing page</Link>
        </motion.p>
      </motion.div>
    </div>
  );
}