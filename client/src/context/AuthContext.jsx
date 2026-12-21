import React, { createContext, useContext, useState, useEffect } from 'react';
import axios from '../config';

const AuthContext = createContext(null);

const TOKEN_KEY = 'case_lens_token';
const USER_KEY = 'case_lens_user';

const FALLBACK_TOKEN_KEY = 'token';

// ✅ Single source of truth for API base URL
// Uses VITE_API_URL from environment, with fallback to Railway production URL
const API_BASE_URL = import.meta.env.VITE_API_URL || 'https://case-lens-mern-production.up.railway.app';
axios.defaults.baseURL = API_BASE_URL.replace(/\/+$/, '');

const applyAuthHeader = (authToken) => {
  if (authToken) {
    axios.defaults.headers.common.Authorization = `Bearer ${authToken}`;
  } else {
    delete axios.defaults.headers.common.Authorization;
  }
};

// Read user from localStorage 'user' with try/catch so it never resets to null on route change
const readStoredUser = () => {
  try {
    const stored = localStorage.getItem(USER_KEY);
    return stored ? JSON.parse(stored) : null;
  } catch {
    return null;
  }
};

// Global interceptor: always attach the latest stored token to every request.
axios.interceptors.request.use((config) => {
  const storedToken = localStorage.getItem(TOKEN_KEY) || localStorage.getItem(FALLBACK_TOKEN_KEY);
  if (storedToken) {
    config.headers = config.headers || {};
    config.headers.Authorization = `Bearer ${storedToken}`;
  }
  return config;
});

// Axios response interceptor: clear token + redirect ONLY on 401 from /api/auth/me or /api/auth/login.
// On 401 from any other endpoint (e.g., /api/subscription/create-checkout), do NOT clear token automatically.
// On 403 from admin/subscription endpoints → do NOT clear token or redirect.
axios.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error.response?.status;
    const url = error.config?.url || '';
    if (status === 401 && (url.includes('/api/auth/me') || url.includes('/api/auth/login'))) {
      const storedToken = localStorage.getItem(TOKEN_KEY) || localStorage.getItem(FALLBACK_TOKEN_KEY);
      if (storedToken) {
        localStorage.removeItem(TOKEN_KEY);
        localStorage.removeItem(FALLBACK_TOKEN_KEY);
        localStorage.removeItem(USER_KEY);
        applyAuthHeader(null);
      }
      if (
        typeof window !== 'undefined' &&
        !['/login', '/register', '/'].includes(window.location.pathname)
      ) {
        window.location.assign('/login');
      }
    }
    // 401 from OTHER endpoints (e.g., /api/subscription/create-checkout): do NOT clear token or redirect
    // 403 from admin/subscription endpoints: do NOT clear token or redirect
    return Promise.reject(error);
  }
);

export const AuthProvider = ({ children }) => {
  // State initialization: user from localStorage 'user' so it persists across route changes
  const [user, setUser] = useState(() => readStoredUser());
  // Token from helper; loading: true only if token exists but user not yet hydrated from /me
  const [token, setToken] = useState(() => localStorage.getItem(TOKEN_KEY) || localStorage.getItem(FALLBACK_TOKEN_KEY));
  // loading starts true only if a token exists and we need to hydrate via /api/auth/me
  const [loading, setLoading] = useState(() => Boolean(localStorage.getItem(TOKEN_KEY) || localStorage.getItem(FALLBACK_TOKEN_KEY)));

  useEffect(() => {
    let active = true;
    const currentToken = localStorage.getItem(TOKEN_KEY) || localStorage.getItem(FALLBACK_TOKEN_KEY);
    const demoToken = localStorage.getItem('demo-token');
    
    // Demo bypass - if demo-token exists, use it directly
    if (demoToken) {
      setToken(demoToken);
      setUser(JSON.parse(localStorage.getItem('user') || '{}'));
      setLoading(false);
      active = false;
    }

    // If no token at all, hydrate finished immediately (unauthenticated)
    if (!currentToken && !demoToken) {
      setUser(null);
      setToken(null);
      setLoading(false);
      return () => { active = false; };
    }

    // Token exists - fetch /api/auth/me to get fresh user data (including role)
    // This runs once on mount (empty deps) - do NOT re-run on every route change
    axios
      .get('/api/auth/me', {
        headers: { Authorization: `Bearer ${currentToken}` },
      })
      .then((res) => {
        if (!active) return;
        const freshUser = res.data?.user || res.data?.data;
        if (freshUser) {
          setUser(freshUser);
          localStorage.setItem(USER_KEY, JSON.stringify(freshUser));
        }
      })
      .catch((err) => {
        if (!active) return;
        // 401 from /me means token is invalid - clear everything; on 403 keep session
        if (err.response?.status === 401) {
          setUser(null);
          setToken(null);
          localStorage.removeItem(TOKEN_KEY);
          localStorage.removeItem(FALLBACK_TOKEN_KEY);
          localStorage.removeItem(USER_KEY);
          applyAuthHeader(null);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => { active = false; };
  }, []); // <-- EMPTY DEPENDENCY ARRAY: runs ONLY on mount, NOT on every route change

  // Re-apply auth header whenever token changes (but NOT on route change)
  useEffect(() => {
    applyAuthHeader(token);
  }, [token]);

  const login = async (email, password) => {
    try {
      const res = await axios.post('/api/auth/login', { email, password });
      if (res.data?.success) {
        const { token: receivedToken, user: receivedUser } = res.data;
        if (!receivedToken || !receivedUser) {
          return { success: true, pendingApproval: true, message: res.data.message };
        }
        // Store token in BOTH localStorage keys
        setToken(receivedToken);
        setUser(receivedUser);
        localStorage.setItem(TOKEN_KEY, receivedToken);
        localStorage.setItem(FALLBACK_TOKEN_KEY, receivedToken);
        localStorage.setItem(USER_KEY, JSON.stringify(receivedUser));
        applyAuthHeader(receivedToken);
        return { success: true, pendingApproval: false, user: receivedUser };
      }
      return { success: false, message: res.data?.message || 'Login failed' };
    } catch (err) {
      const message = err.response?.data?.message || 'Login failed. Please check your credentials.';
      return {
        success: false,
        message,
        needsVerification: Boolean(err.response?.data?.needsVerification),
        requiresOtp: Boolean(err.response?.data?.requiresOtp),
        email: err.response?.data?.email || email,
      };
    }
  };

  const register = async (fullName, email, password, profession = 'other', organization = '') => {
    try {
      const res = await axios.post('/api/auth/register', { fullName, email, password, profession, organization });
      if (res.data?.success) {
        if (res.data?.requiresOtp) {
          return {
            success: true,
            requiresOtp: true,
            email: res.data.email || email,
            devOtp: res.data.devOtp,
            message: res.data.message,
          };
        }
        const { token: receivedToken, user: receivedUser } = res.data;
        if (!receivedToken || !receivedUser) {
          return { success: true, pendingApproval: true, message: res.data.message };
        }
        // Store token in BOTH localStorage keys
        setToken(receivedToken);
        setUser(receivedUser);
        localStorage.setItem(TOKEN_KEY, receivedToken);
        localStorage.setItem(FALLBACK_TOKEN_KEY, receivedToken);
        localStorage.setItem(USER_KEY, JSON.stringify(receivedUser));
        applyAuthHeader(receivedToken);
        return { success: true, pendingApproval: false, user: receivedUser };
      }
      return { success: false, message: res.data?.message || 'Registration failed' };
    } catch (err) {
      const message = err.response?.data?.message || 'Registration failed. Please try again.';
      return { success: false, message };
    }
  };

  const verifyOtp = async (email, otp) => {
    try {
      const res = await axios.post('/api/auth/verify-otp', { email, otp });
      if (res.data?.success) {
        // Store token and user on successful verification
        if (res.data?.token && res.data?.user) {
          setToken(res.data.token);
          setUser(res.data.user);
          localStorage.setItem(TOKEN_KEY, res.data.token);
          localStorage.setItem(FALLBACK_TOKEN_KEY, res.data.token);
          localStorage.setItem(USER_KEY, JSON.stringify(res.data.user));
          applyAuthHeader(res.data.token);
        }
        // Navigate to dashboard - frontend handles navigation
        // The VerifyOTP component will navigate based on this return value
        return {
          success: true,
          approvalStatus: res.data?.approvalStatus,
          message: res.data?.message || 'Email verified.',
          navigateTo: '/dashboard',
          token: res.data.token,
          user: res.data.user,
        };
      }
      return {
        success: false,
        approvalStatus: res.data?.approvalStatus,
        message: res.data?.message || 'Email verification failed.',
      };
    } catch (err) {
      return {
        success: false,
        message: err.response?.data?.message || 'OTP verification failed.',
      };
    }
  };

  const resendOtp = async (email) => {
    try {
      const res = await axios.post('/api/auth/resend-otp', { email });
      return {
        success: Boolean(res.data?.success),
        devOtp: res.data?.devOtp,
        message: res.data?.message || 'OTP resent.',
      };
    } catch (err) {
      return {
        success: false,
        message: err.response?.data?.message || 'Could not resend OTP.',
      };
    }
  };

  const logout = () => {
    setUser(null);
    setToken(null);
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(FALLBACK_TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
    applyAuthHeader(null);
  };

  const updateUser = (updatedUser) => {
    setUser((prev) => {
      const merged = { ...prev, ...updatedUser };
      localStorage.setItem(USER_KEY, JSON.stringify(merged));
      return merged;
    });
  };

  const refreshUser = async () => {
    const currentToken = localStorage.getItem(TOKEN_KEY) || localStorage.getItem(FALLBACK_TOKEN_KEY);
    if (!currentToken) return null;
    try {
      const res = await axios.get('/api/auth/me', {
        headers: { Authorization: `Bearer ${currentToken}` },
      });
      const freshUser = res.data?.user || res.data?.data;
      if (freshUser) {
        setUser(freshUser);
        localStorage.setItem(USER_KEY, JSON.stringify(freshUser));
      }
      return freshUser || null;
    } catch {
      return null;
    }
  };

  const value = {
    user,
    token,
    loading,
    isAuthenticated: Boolean(token || localStorage.getItem(TOKEN_KEY) || localStorage.getItem(FALLBACK_TOKEN_KEY)),
    login,
    register,
    verifyOtp,
    resendOtp,
    logout,
    setUser,
    updateUser,
    refreshUser,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};

export default AuthContext;