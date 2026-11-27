import axios from 'axios';

const DEFAULT_API_BASE_URL = 'http://localhost:3000/api';

export interface ApiEnvConfig {
  VITE_API_BASE_URL?: string;
  VITE_API_URL?: string;
}

/**
 * Normalize an API base URL by trimming trailing slashes and ensuring a single
 * `/api` suffix without duplicating `/api/api`.
 */
export function normalizeApiBaseUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim().replace(/\/+$/, '');
  if (!trimmed) {
    return DEFAULT_API_BASE_URL;
  }
  return /\/api$/i.test(trimmed) ? trimmed : `${trimmed}/api`;
}

/**
 * Resolve the API base URL with priority:
 * `VITE_API_BASE_URL || VITE_API_URL || http://localhost:3000/api`.
 */
export function resolveApiBaseUrl(env: ApiEnvConfig = {}): string {
  const raw =
    env.VITE_API_BASE_URL?.trim() ||
    env.VITE_API_URL?.trim() ||
    DEFAULT_API_BASE_URL;
  return normalizeApiBaseUrl(raw);
}

/**
 * Axios instance configured for CertiChain API.
 * - Base URL from environment variable (`VITE_API_BASE_URL` or `VITE_API_URL`)
 * - Request interceptor adds JWT access token from localStorage
 * - Response interceptor handles 401 → auto token refresh
 */
const api = axios.create({
  baseURL: resolveApiBaseUrl(import.meta.env ?? {}),
  timeout: 15000,
  withCredentials: true, // Send HttpOnly cookies (refresh token)
  headers: {
    'Content-Type': 'application/json',
  },
});

// ── Request interceptor: attach access token ───────────────────────
api.interceptors.request.use(config => {
  const token = localStorage.getItem('access_token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// ── Response interceptor: handle 401 auto-refresh ─────────────────
let isRefreshing = false;
let failedQueue: Array<{
  resolve: (token: string) => void;
  reject: (err: unknown) => void;
}> = [];

function processQueue(error: unknown, token: string | null = null) {
  failedQueue.forEach(prom => {
    if (error) {
      prom.reject(error);
    } else {
      prom.resolve(token!);
    }
  });
  failedQueue = [];
}

api.interceptors.response.use(
  response => response,
  async error => {
    const originalRequest = error.config;
    const url = originalRequest?.url || '';

    // Never attempt token refresh on auth endpoints themselves (prevents deadlock)
    if (
      error.response?.status === 401 &&
      !originalRequest._retry &&
      !url.includes('/auth/login') &&
      !url.includes('/auth/refresh') &&
      !url.includes('/auth/register')
    ) {
      if (isRefreshing) {
        return new Promise((resolve, reject) => {
          failedQueue.push({ resolve, reject });
        }).then(token => {
          originalRequest.headers.Authorization = `Bearer ${token}`;
          return api(originalRequest);
        });
      }

      originalRequest._retry = true;
      isRefreshing = true;

      try {
        const { data } = await api.post('/auth/refresh');
        const newToken = data.data.accessToken;
        localStorage.setItem('access_token', newToken);
        processQueue(null, newToken);
        originalRequest.headers.Authorization = `Bearer ${newToken}`;
        return api(originalRequest);
      } catch (refreshError) {
        processQueue(refreshError, null);
        localStorage.removeItem('access_token');
        if (window.location.pathname !== '/login') {
          window.location.href = '/login';
        }
        return Promise.reject(refreshError);
      } finally {
        isRefreshing = false;
      }
    }

    return Promise.reject(error);
  },
);

export default api;

