import axios from 'axios';
import { getStoredToken, clearAuthSession } from '../utils/authStorage';

// All API calls go through this one instance instead of importing axios directly everywhere.
// That way, the base URL and auth header logic live in exactly one place.
const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || 'http://localhost:5000/api',
});

// Public auth routes where a 401 means bad credentials, NOT an expired session
const PUBLIC_AUTH_PATHS = [
  '/auth/login',
  '/auth/register',
  '/auth/forgot-password',
  '/auth/reset-password',
];

// Attach the current token (from localStorage if "Remember me", else sessionStorage)
api.interceptors.request.use(
  (config) => {
    const token = getStoredToken();
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

// Auto-logout cleanly when an authenticated request fails with 401 (expired/invalidated JWT)
api.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error.response?.status;
    const url = error.config?.url || '';
    const isPublicAuth = PUBLIC_AUTH_PATHS.some((path) => url.startsWith(path));

    if (status === 401 && !isPublicAuth && getStoredToken()) {
      clearAuthSession();
      const message =
        error.response?.data?.message || 'Session expired. Please log in again.';
      window.dispatchEvent(
        new CustomEvent('auth:unauthorized', { detail: { message } })
      );
    }

    return Promise.reject(error);
  }
);

export default api;
