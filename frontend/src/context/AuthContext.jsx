import {
  createContext,
  useContext,
  useEffect,
  useState,
  useCallback,
  useRef,
} from "react";
import { useNavigate } from "react-router-dom";
import {
  auth,
  googleProvider,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
} from "../config/firebase";
import api from "../config/api";

const TOKEN_KEY = "geotemporal_token";
const USER_KEY = "geotemporal_user";

// ─── Context ──────────────────────────────────────────────────────────────────
const AuthContext = createContext(null);

export const useAuth = () => {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside <AuthProvider>");
  return ctx;
};

// ─── Helpers ──────────────────────────────────────────────────────────────────
const parseJwtExpiry = (token) => {
  try {
    const payload = JSON.parse(atob(token.split(".")[1]));
    return payload.exp * 1000;
  } catch {
    return null;
  }
};

const isTokenValid = (token) => {
  if (!token) return false;
  const exp = parseJwtExpiry(token);
  if (!exp) return false;
  return Date.now() < exp;
};

const persistSession = (token, user) => {
  localStorage.setItem(TOKEN_KEY, token);
  localStorage.setItem(USER_KEY, JSON.stringify(user));
};

const clearSession = () => {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(USER_KEY);
};

// ─── Provider ─────────────────────────────────────────────────────────────────
export function AuthProvider({ children }) {
  const navigate = useNavigate();
  const [user, setUser] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem(USER_KEY)) || null;
    } catch {
      return null;
    }
  });
  const [token, setToken] = useState(() => localStorage.getItem(TOKEN_KEY) || null);
  const [loading, setLoading] = useState(true);
  const expiryTimerRef = useRef(null);

  // ─── LOGOUT (Moved FIRST before scheduleAutoLogout) ─────────────────────────
  const logout = useCallback(async () => {
    try {
      await signOut(auth);
      await api.post("/auth/logout").catch(() => {});
    } finally {
      if (expiryTimerRef.current) clearTimeout(expiryTimerRef.current);
      clearSession();
      setUser(null);
      setToken(null);
    }
  }, []); // No dependencies needed

  // ── Auto-logout when token expires (NOW logout is defined) ─────────────────
  const scheduleAutoLogout = useCallback(
    (jwt) => {
      if (expiryTimerRef.current) clearTimeout(expiryTimerRef.current);
      const exp = parseJwtExpiry(jwt);
      if (!exp) return;
      const delay = exp - Date.now();
      if (delay <= 0) {
        logout();
        return;
      }
      expiryTimerRef.current = setTimeout(() => {
        logout();
        navigate("/login", { replace: true });
      }, delay);
    },
    [logout, navigate] // ✅ Add correct dependencies
  );

  // ─── REFRESH USER PROFILE ──────────────────────────────────────────────────
  const refreshUserProfile = useCallback(async () => {
    if (!token) {
      console.log("No token available, cannot refresh profile");
      return null;
    }

    try {
      console.log("Fetching user profile from backend API...");
      const response = await api.get("/auth/profile");
      
      if (response.data.success) {
        const freshUser = response.data.user;
        console.log("Profile fetched successfully:", freshUser);
        
        localStorage.setItem(USER_KEY, JSON.stringify(freshUser));
        setUser(freshUser);
        
        return freshUser;
      } else {
        console.error("Failed to fetch profile:", response.data.message);
        return null;
      }
    } catch (error) {
      console.error("Error fetching user profile:", error);
      if (error.response?.status === 401) {
        console.log("Token expired, logging out...");
        await logout();
        navigate("/login", { replace: true });
      }
      return null;
    }
  }, [token, logout, navigate]);

  // ── Listen for global 401 events from Axios interceptor ──────────────────
  useEffect(() => {
    const handle = () => {
      setUser(null);
      setToken(null);
      navigate("/login", { replace: true });
    };
    window.addEventListener("auth:logout", handle);
    return () => window.removeEventListener("auth:logout", handle);
  }, [navigate]);

  // ── On mount: validate stored token ──────────────────────────────────────
  useEffect(() => {
    const storedToken = localStorage.getItem(TOKEN_KEY);
    if (storedToken && isTokenValid(storedToken)) {
      setToken(storedToken);
      scheduleAutoLogout(storedToken);
    } else if (storedToken) {
      clearSession();
      setUser(null);
      setToken(null);
    }
    setLoading(false);
  }, [scheduleAutoLogout]);

  // ─── SIGNUP ────────────────────────────────────────────────────────────────
  const signup = async ({ name, email, password }) => {
    setLoading(true);
    try {
      const credential = await createUserWithEmailAndPassword(auth, email, password);
      await updateProfile(credential.user, { displayName: name });
      const { uid } = credential.user;

      const { data } = await api.post("/auth/signup", { uid, name, email });

      if (!data.success) throw new Error(data.message);

      persistSession(data.token, data.user);
      setToken(data.token);
      setUser(data.user);
      scheduleAutoLogout(data.token);

      return { success: true, user: data.user };
    } catch (error) {
      const message = mapFirebaseError(error) || error.response?.data?.message || error.message;
      throw new Error(message);
    } finally {
      setLoading(false);
    }
  };

  // ─── LOGIN ─────────────────────────────────────────────────────────────────
  const login = async ({ email, password }) => {
    setLoading(true);
    try {
      const credential = await signInWithEmailAndPassword(auth, email, password);
      const { uid } = credential.user;

      const { data } = await api.post("/auth/login", { uid });

      if (!data.success) throw new Error(data.message);

      persistSession(data.token, data.user);
      setToken(data.token);
      setUser(data.user);
      scheduleAutoLogout(data.token);

      return { success: true, user: data.user };
    } catch (error) {
      const message = mapFirebaseError(error) || error.response?.data?.message || error.message;
      throw new Error(message);
    } finally {
      setLoading(false);
    }
  };

  // ─── GOOGLE LOGIN ──────────────────────────────────────────────────────────
  const loginWithGoogle = async () => {
    setLoading(true);
    try {
      const result = await signInWithPopup(auth, googleProvider);
      const idToken = await result.user.getIdToken();

      const { data } = await api.post("/auth/google", { idToken });

      if (!data.success) throw new Error(data.message);

      persistSession(data.token, data.user);
      setToken(data.token);
      setUser(data.user);
      scheduleAutoLogout(data.token);

      return { success: true, user: data.user };
    } catch (error) {
      const message = mapFirebaseError(error) || error.response?.data?.message || error.message;
      throw new Error(message);
    } finally {
      setLoading(false);
    }
  };

  // ─── HELPERS ───────────────────────────────────────────────────────────────
  const getCurrentUser = () => user;
  const isAuthenticated = () => !!token && isTokenValid(token);
  const getTokenExpiry = () => (token ? parseJwtExpiry(token) : null);

  const value = {
    user,
    token,
    loading,
    signup,
    login,
    loginWithGoogle,
    logout,
    refreshUserProfile,
    getCurrentUser,
    isAuthenticated,
    getTokenExpiry,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

// ─── Firebase error mapper ─────────────────────────────────────────────────────
function mapFirebaseError(error) {
  const map = {
    "auth/email-already-in-use": "This email is already registered.",
    "auth/invalid-email": "Please enter a valid email address.",
    "auth/weak-password": "Password must be at least 6 characters.",
    "auth/user-not-found": "No account found with this email.",
    "auth/wrong-password": "Incorrect password.",
    "auth/too-many-requests": "Too many attempts. Please try again later.",
    "auth/network-request-failed": "Network error. Check your connection.",
    "auth/popup-closed-by-user": "Google sign-in was cancelled.",
    "auth/cancelled-popup-request": null,
    "auth/invalid-credential": "Invalid credentials. Please try again.",
  };
  return map[error.code] ?? null;
}