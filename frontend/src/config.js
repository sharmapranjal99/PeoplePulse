// Build-time configuration. It is intentionally NOT editable at runtime, so saved
// browser settings can never redirect authenticated API requests.
//
// - Production builds default to "/api": the frontend host (Vercel) forwards /api/*
//   to the backend, so the API is same-origin and the session cookie is first-party.
// - Development defaults to the local Express server.
// - VITE_API_BASE_URL (e.g. in frontend/.env.local or the hosting dashboard)
//   overrides both.
export const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL || (import.meta.env.PROD ? '/api' : 'http://localhost:5000/api');
