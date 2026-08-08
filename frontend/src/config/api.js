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
export const analyzeYears = (startYear, endYear) =>
  api.post("/ml/analyze", { startYear, endYear });

export const getAvailableYears = () =>
  api.get("/ml/years");

export const getMlHealth = () =>
  api.get("/ml/health");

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