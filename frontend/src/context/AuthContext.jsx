import { createContext, useState, useContext, useEffect, useCallback } from "react";
import api from "../api/axios";
import {
  getStoredToken,
  getStoredUser,
  setAuthSession,
  updateStoredUser,
  clearAuthSession,
} from "../utils/authStorage";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => getStoredUser());
  const [token, setToken] = useState(() => getStoredToken());
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const isAuthenticated = !!token;

  const clearError = useCallback(() => setError(null), []);

  // Auto-logout triggered by axios interceptor on expired or invalidated JWT
  useEffect(() => {
    const handleUnauthorized = (event) => {
      setToken(null);
      setUser(null);
      setError(event.detail?.message || "Session expired. Please log in again.");
    };

    window.addEventListener("auth:unauthorized", handleUnauthorized);
    return () => window.removeEventListener("auth:unauthorized", handleUnauthorized);
  }, []);

  const handleAuthSuccess = (data, rememberMe = true) => {
    const { token: newToken, ...userData } = data;
    setToken(newToken);
    setUser(userData);
    setAuthSession(newToken, userData, rememberMe);
  };

  // Step 1 of signup: validate details & send OTP email
  const requestRegisterOtp = async (name, email, password) => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.post("/auth/register/request-otp", {
        name,
        email,
        password,
      });
      return { ok: true, data: res.data };
    } catch (err) {
      setError(
        err.response?.data?.message || "Could not send verification code"
      );
      return { ok: false, retryAfterSeconds: err.response?.data?.retryAfterSeconds };
    } finally {
      setLoading(false);
    }
  };

  // Step 2 of signup: verify OTP & create account
  const verifyRegisterOtp = async (email, otp) => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.post("/auth/register/verify-otp", { email, otp });
      handleAuthSuccess(res.data, true);
      return true;
    } catch (err) {
      setError(err.response?.data?.message || "Verification failed");
      return false;
    } finally {
      setLoading(false);
    }
  };

  const login = async (email, password, rememberMe = true) => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.post("/auth/login", { email, password, rememberMe });
      handleAuthSuccess(res.data, rememberMe);
      return true;
    } catch (err) {
      setError(err.response?.data?.message || "Login failed");
      return false;
    } finally {
      setLoading(false);
    }
  };

  // Step 1 of forgot password: send reset OTP email
  const requestPasswordResetOtp = async (email) => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.post("/auth/forgot-password", { email });
      return { ok: true, data: res.data };
    } catch (err) {
      setError(err.response?.data?.message || "Could not send reset code");
      return { ok: false, retryAfterSeconds: err.response?.data?.retryAfterSeconds };
    } finally {
      setLoading(false);
    }
  };

  // Step 2 of forgot password: verify OTP & get short-lived single-use reset token
  const verifyPasswordResetOtp = async (email, otp) => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.post("/auth/forgot-password/verify-otp", {
        email,
        otp,
      });
      return { ok: true, resetToken: res.data.resetToken };
    } catch (err) {
      setError(err.response?.data?.message || "Invalid verification code");
      return { ok: false };
    } finally {
      setLoading(false);
    }
  };

  // Step 3 of forgot password: set new password using reset token
  const resetPassword = async (resetToken, newPassword) => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.post("/auth/reset-password", {
        resetToken,
        newPassword,
      });
      return { ok: true, message: res.data.message };
    } catch (err) {
      setError(err.response?.data?.message || "Failed to reset password");
      return { ok: false };
    } finally {
      setLoading(false);
    }
  };

  const logout = () => {
    setToken(null);
    setUser(null);
    setError(null);
    clearAuthSession();
  };

  const updateProfile = async (profileData) => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.put("/auth/profile", profileData);
      setUser(res.data);
      updateStoredUser(res.data);
      return true;
    } catch (err) {
      setError(err.response?.data?.message || "Failed to update profile");
      return false;
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        isAuthenticated,
        loading,
        error,
        clearError,
        requestRegisterOtp,
        verifyRegisterOtp,
        login,
        requestPasswordResetOtp,
        verifyPasswordResetOtp,
        resetPassword,
        logout,
        updateProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
}
