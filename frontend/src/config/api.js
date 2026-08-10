import axios from "axios";

const TOKEN_KEY = "geotemporal_token";

const api = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || "http://localhost:5000/api",
  timeout: 9000_000,   // 5 min 10 s — inference can be slow on CPU
  headers: { "Content-Type": "application/json" },
});

// ── Request interceptor: attach JWT ──────────────────────────────────────────
api.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem(TOKEN_KEY);
    if (token) config.headers.Authorization = `Bearer ${token}`;
    return config;
  },
  (error) => Promise.reject(error)
);

// ── Response interceptor: handle 401 globally ────────────────────────────────
api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      const code = error.response?.data?.code;
      if (code === "TOKEN_EXPIRED" || code === "INVALID_TOKEN") {
        localStorage.removeItem(TOKEN_KEY);
        localStorage.removeItem("geotemporal_user");
        window.dispatchEvent(new Event("auth:logout"));
      }
    }
    return Promise.reject(error);
  }
);

// ── ML helpers ────────────────────────────────────────────────────────────────
// Requirement 2/3/4/8/9: this now returns one of three response shapes —
//   { cached: true,  status: "cached",  result }       -> already analyzed, no jobId
//   { cached: false, status: "running", jobId|null }    -> someone else is already running it
//   { cached: false, status: "started", jobId }          -> this call just started a new job
// AnalysisPanel.jsx branches on `cached`/`status`, not just `jobId`.
export const analyzeYears = (startYear, endYear) =>
  api.post("/ml/analyze", { startYear, endYear });

// NEW — Requirement 8/9: poll an analysis record. Used when the backend
// responds with status:"running" but no jobId yet (another request owns
// it and hasn't attached a Python job_id to it yet), so this component
// can keep checking until a jobId appears (or the analysis finishes).
export const getAnalysisStatus = (analysisId) =>
  api.get(`/ml/analysis/${analysisId}`);

export const getJobResult = (jobId) =>
  api.get(`/ml/result/${jobId}`);

export const getAvailableYears = () =>
  api.get("/ml/years");

export const getMlHealth = () =>
  api.get("/ml/health");

// ── Export helpers (Prompt 9) ──────────────────────────────────────────────
// GeoTIFF/Shapefile need real geospatial libraries, so these go through
// Node -> Flask (export_api.py) rather than being generated client-side.
// No inference runs — the already-fetched `result` is posted as-is.
export const exportGeoTiffFile = (result, layer = "changeMap") =>
  api.post("/export/geotiff", { result, layer }, { responseType: "blob" });

export const exportShapefileZip = (result) =>
  api.post("/export/shapefile", { result }, { responseType: "blob" });

// ── History helpers ───────────────────────────────────────────────────────────
export const saveAnalysisHistory = (startYear, endYear, result) =>
  api.post("/history/save", { startYear, endYear, result });

export const getAnalysisHistory = (page = 1, limit = 10, year = null) =>
  api.get("/history", { params: { page, limit, ...(year ? { year } : {}) } });

export const getAnalysisHistoryById = (id) =>
  api.get(`/history/${id}`);

export const deleteAnalysisHistory = (id) =>
  api.delete(`/history/${id}`);

export default api;