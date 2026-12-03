// Build-time configuration. Set VITE_API_BASE_URL in the environment (e.g. a
// .env file) before `npm run dev` / `npm run build`. It is intentionally NOT
// editable at runtime, so saved browser settings can never redirect
// authenticated API requests.
export const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000/api';
