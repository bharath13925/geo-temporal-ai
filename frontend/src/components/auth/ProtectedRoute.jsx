import { Navigate, useLocation } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";
import { motion } from "framer-motion";
import { Globe2 } from "lucide-react";

export default function ProtectedRoute({ children }) {
  const { isAuthenticated, loading } = useAuth();
  const location = useLocation();

  // Show spinner while auth state resolves on first load
  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center" style={{ background: "#050505" }}>
        <motion.div
          animate={{ rotate: 360 }}
          transition={{ duration: 1.2, repeat: Infinity, ease: "linear" }}
          className="relative w-12 h-12"
          aria-label="Loading…"
          role="status"
        >
          <div className="absolute inset-0 rounded-full border-2 border-transparent border-t-red-500 border-r-orange-500" />
          <Globe2 size={18} className="absolute inset-0 m-auto text-red-400" />
        </motion.div>
      </div>
    );
  }

  if (!isAuthenticated()) {
    // Preserve intended destination so we can redirect back after login
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  return children;
}