import axios from 'axios';
import { API_BASE_URL } from '../config';

// Base Axios instance configured for future Express + MongoDB backend integration.
// The base URL comes only from build-time config (VITE_API_BASE_URL), never from
// saved browser settings.
const api = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
  timeout: 10000,
});

// Request interceptor to automatically attach JWT auth token when available
api.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('peoplepulse_token');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => {
    return Promise.reject(error);
  }
);

// Response interceptor for centralized error and authentication response handling
api.interceptors.response.use(
  (response) => {
    return response;
  },
  (error) => {
    if (error.response?.status === 401) {
      // In production, handle token refresh or redirect to login
      console.warn('Unauthorized request - session may have expired.');
    }
    return Promise.reject(error);
  }
);

export default api;

