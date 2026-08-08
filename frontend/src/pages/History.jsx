/**
 * History.jsx
 * ==============
 * Lists all previous change-detection analyses for the signed-in user.
 *   - Newest first (backend already sorts by createdAt desc)
 *   - Pagination (page/limit, server-side via GET /api/history)
 *   - Search by year (matches either startYear or endYear)
 *   - Delete an entry (DELETE /api/history/:id)
 *   - Click a row to open AnalysisDetails.jsx
 */

import { useState, useEffect, useCallback } from "react";
import { useNavigate, Link } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import {
  Globe2, Search, Trash2, ChevronLeft, ChevronRight,
  Calendar, TrendingUp, Layers, Shield, ArrowLeft, X,
} from "lucide-react";

import { getAnalysisHistory, deleteAnalysisHistory } from "../config/api";
import AnimatedGrid from "../components/AnimatedGrid";
import FloatingParticles from "../components/FloatingParticles";
import { HistoryRowSkeleton, EmptyState, NoSearchResultsState } from "../components/Skeleton";

function HistoryRow({ entry, onOpen, onDelete, delay }) {
  const [confirming, setConfirming] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const handleDeleteClick = async (e) => {
    e.stopPropagation();
    if (!confirming) {
      setConfirming(true);
      setTimeout(() => setConfirming(false), 3000);
      return;
    }
    setDeleting(true);
    await onDelete(entry.id);
  };

  const dateStr = entry.createdAt
    ? new Date(entry.createdAt).toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" })
    : "—";

  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: deleting ? 0 : 1, y: 0 }}
      exit={{ opacity: 0, x: -20 }}
      transition={{ duration: 0.35, delay }}
      whileHover={{ y: -2, backgroundColor: "rgba(255,255,255,0.035)" }}
      onClick={() => onOpen(entry.id)}
      className="flex items-center gap-4 p-4 rounded-2xl cursor-pointer group"
      style={{ background: "rgba(255,255,255,0.02)", border: "1px solid rgba(255,255,255,0.06)" }}
    >
      <div
        className="w-11 h-11 rounded-xl flex items-center justify-center shrink-0"
        style={{ background: "rgba(239,68,68,0.12)", border: "1px solid rgba(239,68,68,0.2)" }}
      >
        <Calendar size={16} className="text-red-400" />
      </div>

      <div className="flex-1 min-w-0">
        <p className="text-sm font-semibold text-white" style={{ fontFamily: "Inter, sans-serif" }}>
          {entry.startYear} → {entry.endYear}
        </p>
        <p className="text-xs text-[#777] truncate mt-0.5" style={{ fontFamily: "Inter, sans-serif" }}>
          {entry.dominantTransition || "No transition data"} · {dateStr}
        </p>
      </div>

      <div className="hidden sm:flex items-center gap-2 text-right shrink-0">
        <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg" style={{ background: "rgba(255,255,255,0.04)" }}>
          <Layers size={11} className="text-orange-400" />
          <span className="text-xs text-[#D4D4D8]" style={{ fontFamily: "Inter, sans-serif" }}>
            {entry.changedAreaHa?.toFixed(1)} ha
          </span>
        </div>
        <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg" style={{ background: "rgba(255,255,255,0.04)" }}>
          <Shield size={11} className="text-green-400" />
          <span className="text-xs text-[#D4D4D8]" style={{ fontFamily: "Inter, sans-serif" }}>
            {entry.confidence?.toFixed(1)}%
          </span>
        </div>
      </div>

      <motion.button
        onClick={handleDeleteClick}
        whileHover={{ scale: 1.1 }}
        whileTap={{ scale: 0.9 }}
        className="p-2 rounded-lg shrink-0 cursor-pointer transition-colors focus:outline-none"
        style={{
          background: confirming ? "rgba(239,68,68,0.2)" : "rgba(255,255,255,0.03)",
          border: confirming ? "1px solid rgba(239,68,68,0.4)" : "1px solid rgba(255,255,255,0.07)",
          color: confirming ? "#f87171" : "#666",
        }}
        aria-label={confirming ? "Confirm delete" : "Delete analysis"}
        title={confirming ? "Click again to confirm" : "Delete"}
      >
        {confirming ? <X size={14} /> : <Trash2 size={14} />}
      </motion.button>
    </motion.div>
  );
}

export default function History() {
  const navigate = useNavigate();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState({ totalPages: 1, total: 0 });
  const [yearQuery, setYearQuery] = useState("");

  const fetchHistory = useCallback(async (p = 1, year = null) => {
    setLoading(true);
    setError("");
    try {
      const { data } = await getAnalysisHistory(p, 10, year);
      if (data.success) {
        setItems(data.history);
        setPagination(data.pagination);
      } else {
        setError(data.message || "Could not load history.");
      }
    } catch (err) {
      setError(err.response?.data?.message || "Could not load history.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchHistory(page, yearQuery ? parseInt(yearQuery, 10) : null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page]);

  const handleSearch = (e) => {
    e.preventDefault();
    setPage(1);
    fetchHistory(1, yearQuery ? parseInt(yearQuery, 10) : null);
  };

  const handleClearSearch = () => {
    setYearQuery("");
    setPage(1);
    fetchHistory(1, null);
  };

  const handleDelete = async (id) => {
    try {
      await deleteAnalysisHistory(id);
      setItems((prev) => prev.filter((it) => it.id !== id));
    } catch {
      setError("Could not delete that entry. Please try again.");
    }
  };

  return (
    <div className="min-h-screen relative" style={{ background: "#050505" }}>
      <AnimatedGrid className="opacity-40" />
      <FloatingParticles />

      <div
        className="absolute top-0 left-1/2 -translate-x-1/2 w-[800px] h-[400px] pointer-events-none"
        style={{
          background: "radial-gradient(ellipse at top, rgba(239,68,68,0.06) 0%, transparent 70%)",
          filter: "blur(60px)",
        }}
        aria-hidden="true"
      />

      <div className="relative z-10 min-h-screen flex flex-col">
        {/* Top bar */}
        <header
          className="sticky top-0 z-50 backdrop-blur-xl"
          style={{ background: "rgba(5,5,5,0.85)", borderBottom: "1px solid rgba(255,255,255,0.06)" }}
        >
          <div className="max-w-5xl mx-auto px-6 py-4 flex items-center justify-between">
            <Link to="/dashboard" className="flex items-center gap-2.5 group cursor-pointer" aria-label="Back to dashboard">
              <motion.div className="relative w-7 h-7" whileHover={{ rotate: 12, scale: 1.08 }}>
                <div className="absolute inset-0 rounded-lg bg-gradient-to-br from-red-500 to-orange-500" />
                <Globe2 size={14} className="absolute inset-0 m-auto text-white" />
              </motion.div>
              <span className="font-bold text-base text-white hidden sm:block" style={{ fontFamily: "Poppins, sans-serif" }}>
                Geo<span className="text-transparent bg-clip-text bg-gradient-to-r from-red-400 to-orange-400">Temporal</span>
                <span className="text-[#A1A1AA] font-light"> AI</span>
              </span>
            </Link>
            <motion.button
              onClick={() => navigate("/dashboard")}
              whileHover={{ x: -2 }}
              className="flex items-center gap-1.5 text-sm text-[#A1A1AA] hover:text-white transition-colors cursor-pointer"
              style={{ fontFamily: "Inter, sans-serif" }}
            >
              <ArrowLeft size={14} /> Dashboard
            </motion.button>
          </div>
        </header>

        <main className="flex-1 max-w-5xl mx-auto w-full px-6 py-10">
          <div className="mb-8">
            <p className="text-xs font-semibold tracking-widest uppercase text-red-400 mb-2" style={{ fontFamily: "Inter, sans-serif" }}>
              Mission Archive
            </p>
            <h1 className="text-3xl sm:text-4xl font-bold text-white" style={{ fontFamily: "Poppins, sans-serif" }}>
              Analysis History
            </h1>
            <p className="mt-2 text-[#A1A1AA] text-sm" style={{ fontFamily: "Inter, sans-serif" }}>
              {pagination.total} saved {pagination.total === 1 ? "analysis" : "analyses"}
            </p>
          </div>

          {/* Search */}
          <form onSubmit={handleSearch} className="flex items-center gap-2 mb-6">
            <div className="relative flex-1 max-w-xs">
              <Search size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#666]" />
              <input
                type="number"
                placeholder="Search by year (e.g. 2020)"
                value={yearQuery}
                onChange={(e) => setYearQuery(e.target.value)}
                className="w-full pl-10 pr-4 py-2.5 rounded-xl text-sm text-white placeholder-[#555] focus:outline-none"
                style={{
                  background: "rgba(255,255,255,0.03)",
                  border: "1px solid rgba(255,255,255,0.08)",
                  fontFamily: "Inter, sans-serif",
                }}
              />
            </div>
            <motion.button
              type="submit"
              whileHover={{ scale: 1.03 }}
              whileTap={{ scale: 0.97 }}
              className="px-4 py-2.5 rounded-xl text-sm font-medium text-white cursor-pointer"
              style={{ background: "rgba(239,68,68,0.15)", border: "1px solid rgba(239,68,68,0.3)", fontFamily: "Inter, sans-serif" }}
            >
              Search
            </motion.button>
            {yearQuery && (
              <motion.button
                type="button"
                onClick={handleClearSearch}
                whileHover={{ scale: 1.03 }}
                className="px-3 py-2.5 rounded-xl text-sm text-[#A1A1AA] hover:text-white cursor-pointer"
                style={{ background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.08)" }}
              >
                Clear
              </motion.button>
            )}
          </form>

          {error && (
            <motion.div
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              className="mb-5 px-4 py-3 rounded-xl text-sm"
              style={{ background: "rgba(239,68,68,0.08)", border: "1px solid rgba(239,68,68,0.2)", color: "#fca5a5" }}
            >
              {error}
            </motion.div>
          )}

          {/* List */}
          <div className="flex flex-col gap-2.5">
            {loading ? (
              Array.from({ length: 5 }).map((_, i) => <HistoryRowSkeleton key={i} />)
            ) : items.length === 0 ? (
              yearQuery ? (
                <NoSearchResultsState />
              ) : (
                <EmptyState
                  icon={TrendingUp}
                  title="No analyses yet"
                  desc="Run your first change-detection analysis from the dashboard and it will show up here automatically."
                  action={
                    <motion.button
                      onClick={() => navigate("/dashboard")}
                      whileHover={{ scale: 1.03 }}
                      whileTap={{ scale: 0.97 }}
                      className="px-5 py-2.5 rounded-xl text-sm font-medium text-white cursor-pointer"
                      style={{ background: "linear-gradient(135deg, #EF4444, #F97316)", fontFamily: "Inter, sans-serif" }}
                    >
                      Go to Dashboard
                    </motion.button>
                  }
                />
              )
            ) : (
              <AnimatePresence>
                {items.map((entry, i) => (
                  <HistoryRow
                    key={entry.id}
                    entry={entry}
                    delay={i * 0.04}
                    onOpen={(id) => navigate(`/history/${id}`)}
                    onDelete={handleDelete}
                  />
                ))}
              </AnimatePresence>
            )}
          </div>

          {/* Pagination */}
          {!loading && items.length > 0 && pagination.totalPages > 1 && (
            <div className="flex items-center justify-center gap-3 mt-8">
              <motion.button
                onClick={() => setPage((p) => Math.max(p - 1, 1))}
                disabled={page <= 1}
                whileHover={page > 1 ? { scale: 1.1 } : {}}
                className="p-2 rounded-lg disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
                style={{ background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.08)" }}
              >
                <ChevronLeft size={14} className="text-[#A1A1AA]" />
              </motion.button>
              <span className="text-xs text-[#A1A1AA]" style={{ fontFamily: "Inter, sans-serif" }}>
                Page {page} of {pagination.totalPages}
              </span>
              <motion.button
                onClick={() => setPage((p) => Math.min(p + 1, pagination.totalPages))}
                disabled={page >= pagination.totalPages}
                whileHover={page < pagination.totalPages ? { scale: 1.1 } : {}}
                className="p-2 rounded-lg disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
                style={{ background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.08)" }}
              >
                <ChevronRight size={14} className="text-[#A1A1AA]" />
              </motion.button>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}