import axios from 'axios';
import { API_BASE_URL } from '../config';

// Axios instance for the PeoplePulse Express API.
// - The base URL comes only from build-time config (VITE_API_BASE_URL).
// - The session is an HttpOnly cookie set by the server (never readable by JS),
//   so requests are sent withCredentials and no token is stored in localStorage.
// - X-Requested-With is required by the server's CSRF protection.
const api = axios.create({
  baseURL: API_BASE_URL,
  withCredentials: true,
  headers: {
    'Content-Type': 'application/json',
    'X-Requested-With': 'XMLHttpRequest',
  },
  timeout: 30000,
});

// Fired when an authenticated request is rejected with 401 (session expired or
// revoked), so the auth context can return the user to the login page.
export const authEvents = new EventTarget();
export const SESSION_EXPIRED = 'session-expired';

// Converts any failure into an Error with a user-facing message from the server.
api.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error.response?.status;
    const serverMessage = error.response?.data?.error?.message;
    const message =
      serverMessage ||
      (error.code === 'ECONNABORTED'
        ? 'The server took too long to respond. Please try again.'
        : !error.response
          ? 'Unable to reach the PeoplePulse server. Please check that the backend is running and try again.'
          : 'Something went wrong. Please try again.');
    const friendly = new Error(message);
    friendly.status = status;
    friendly.code = error.response?.data?.error?.code;
    const url = error.config?.url || '';
    if (status === 401 && !url.startsWith('/auth/')) authEvents.dispatchEvent(new Event(SESSION_EXPIRED));
    return Promise.reject(friendly);
  }
);

export default api;
