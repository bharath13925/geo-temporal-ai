/**
 * Skeleton.jsx
 * ===============
 * Small set of reusable shimmering loading-skeleton primitives, plus a
 * couple of ready-made empty states. Used by History.jsx while fetching,
 * and anywhere else a card needs a polished loading placeholder instead
 * of a blank flash or a generic spinner.
 */

import { motion } from "framer-motion";
import { Inbox, SearchX } from "lucide-react";

export function SkeletonBlock({ className = "", style = {} }) {
  return (
    <div
      className={`relative overflow-hidden rounded-xl ${className}`}
      style={{ background: "rgba(255,255,255,0.05)", ...style }}
    >
      <motion.div
        className="absolute inset-0"
        style={{
          background: "linear-gradient(90deg, transparent, rgba(255,255,255,0.06), transparent)",
        }}
        animate={{ x: ["-100%", "100%"] }}
        transition={{ duration: 1.4, repeat: Infinity, ease: "linear" }}
      />
    </div>
  );
}

export function HistoryRowSkeleton() {
  return (
    <div
      className="flex items-center gap-4 p-4 rounded-2xl"
      style={{ background: "rgba(255,255,255,0.02)", border: "1px solid rgba(255,255,255,0.06)" }}
    >
      <SkeletonBlock className="w-10 h-10 shrink-0" />
      <div className="flex-1 flex flex-col gap-2">
        <SkeletonBlock className="h-3.5 w-1/3" />
        <SkeletonBlock className="h-3 w-1/2" />
      </div>
      <SkeletonBlock className="h-6 w-16 shrink-0" />
      <SkeletonBlock className="h-6 w-20 shrink-0 hidden sm:block" />
    </div>
  );
}

export function CardSkeleton({ height = 180 }) {
  return (
    <div
      className="rounded-3xl p-6"
      style={{ background: "rgba(255,255,255,0.025)", border: "1px solid rgba(255,255,255,0.08)" }}
    >
      <div className="flex items-center gap-3 mb-5">
        <SkeletonBlock className="w-9 h-9" />
        <div className="flex-1 flex flex-col gap-2">
          <SkeletonBlock className="h-3 w-1/3" />
          <SkeletonBlock className="h-2.5 w-1/2" />
        </div>
      </div>
      <SkeletonBlock style={{ height }} className="w-full" />
    </div>
  );
}

export function EmptyState({ icon: Icon = Inbox, title, desc, action }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      className="flex flex-col items-center justify-center text-center py-16 px-6"
    >
      <motion.div
        className="w-14 h-14 rounded-2xl flex items-center justify-center mb-4"
        style={{ background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.08)" }}
        animate={{ y: [0, -4, 0] }}
        transition={{ duration: 2.4, repeat: Infinity, ease: "easeInOut" }}
      >
        <Icon size={22} className="text-[#666]" />
      </motion.div>
      <p className="text-sm font-semibold text-white mb-1" style={{ fontFamily: "Inter, sans-serif" }}>
        {title}
      </p>
      {desc && (
        <p className="text-xs text-[#777] max-w-xs" style={{ fontFamily: "Inter, sans-serif" }}>
          {desc}
        </p>
      )}
      {action && <div className="mt-5">{action}</div>}
    </motion.div>
  );
}

export function NoSearchResultsState() {
  return (
    <EmptyState
      icon={SearchX}
      title="No analyses match that year"
      desc="Try a different year, or clear the search to see your full history."
    />
  );
}