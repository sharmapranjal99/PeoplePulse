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

// ---- Cold starts (free hosting tiers sleep when idle and take ~1 minute to wake) ----
// Only READ requests (GET) are retried automatically: retrying a write could create
// duplicates. A GET is retried when the server is unreachable, times out, answers
// 502/503/504, or returns a non-JSON "waking up" page instead of API JSON.
const MAX_GET_RETRIES = 3;
const RETRYABLE_STATUS = new Set([502, 503, 504]);
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function retryGet(config) {
  config.__retryCount = (config.__retryCount || 0) + 1;
  await wait(config.__retryCount * 3000); // 3 s, 6 s, 9 s
  return api(config);
}

const canRetry = (config) =>
  Boolean(config) && (config.method || 'get').toLowerCase() === 'get' && (config.__retryCount || 0) < MAX_GET_RETRIES;

// Converts any failure into an Error with a user-facing message from the server.
api.interceptors.response.use(
  (response) => {
    const isJson = /application\/json/i.test(response.headers?.['content-type'] || '');
    if (isJson || response.status === 204) return response;
    if (canRetry(response.config)) return retryGet(response.config);
    const notJson = new Error('The PeoplePulse server is starting up. Please try again in a moment.');
    notJson.status = response.status;
    return Promise.reject(notJson);
  },
  async (error) => {
    if (error.code !== 'ERR_CANCELED' && canRetry(error.config) && (!error.response || RETRYABLE_STATUS.has(error.response.status))) {
      return retryGet(error.config);
    }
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
