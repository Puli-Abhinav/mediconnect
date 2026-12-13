import axios from 'axios';

const TOKEN_STORAGE_KEY = 'mediconnect_token';

export function getStoredToken() {
  try {
    return window.localStorage.getItem(TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function setStoredToken(token) {
  try {
    window.localStorage.setItem(TOKEN_STORAGE_KEY, token);
  } catch {
    // Ignore storage errors (e.g., private browsing or quota restrictions).
  }
}

export function clearStoredToken() {
  try {
    window.localStorage.removeItem(TOKEN_STORAGE_KEY);
  } catch {
    // Ignore storage errors.
  }
}

let unauthorizedHandler = null;

export function setUnauthorizedHandler(handler) {
  unauthorizedHandler = handler;
}

const rawApiUrl = import.meta.env.VITE_API_URL || 'http://localhost:3000/api';
const apiBaseUrl = rawApiUrl.trim().replace(/\/+$/, '');

const apiClient = axios.create({
  baseURL: apiBaseUrl,
  headers: {
    'Content-Type': 'application/json',
  },
});

apiClient.interceptors.request.use((config) => {
  const token = getStoredToken();
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

apiClient.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error?.response?.status;
    const errorCode = error?.response?.data?.error?.code;
    const requestUrl = error?.config?.url || '';
    const isLoginRequest = requestUrl.endsWith('/auth/login');
    const isDeactivated = status === 403 && errorCode === 'ACCOUNT_DEACTIVATED';

    if ((status === 401 || isDeactivated) && !isLoginRequest) {
      clearStoredToken();
      const message = isDeactivated ? 'Account is deactivated' : null;
      if (unauthorizedHandler) {
        unauthorizedHandler(message);
      } else if (window.location.pathname !== '/login') {
        window.location.assign('/login');
      }
    }

    return Promise.reject(error);
  }
);

export default apiClient;
