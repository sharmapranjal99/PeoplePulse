import { badRequest, forbidden } from '../utils/httpError.js';

// ---------- NoSQL-injection guard ----------
// Rejects any request whose body, query or route params contain keys that MongoDB
// would treat as operators ("$...") or nested paths ("a.b"). Defence in depth on
// top of strict validators and mongoose sanitizeFilter.
function hasUnsafeKey(value, depth = 0) {
  if (depth > 20) return true;
  if (Array.isArray(value)) return value.some((v) => hasUnsafeKey(v, depth + 1));
  if (value && typeof value === 'object') {
    return Object.keys(value).some((key) => key.startsWith('$') || key.includes('.') || hasUnsafeKey(value[key], depth + 1));
  }
  return false;
}

export function rejectUnsafeKeys(req, res, next) {
  if (hasUnsafeKey(req.body) || hasUnsafeKey(req.query) || hasUnsafeKey(req.params)) {
    return next(badRequest('Request contains unsupported field names.'));
  }
  next();
}

// ---------- CSRF protection ----------
// Sessions use an HttpOnly cookie. Every state-changing request must:
//  1. carry the custom header X-Requested-With: XMLHttpRequest. Browsers cannot
//     send custom headers cross-site without a CORS preflight, and CORS only
//     allows CLIENT_URL - so a malicious site cannot forge this request;
//  2. if the browser sends an Origin/Referer, it must be an allowed client origin.
const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

export function csrfProtection(allowedOrigins) {
  const allowed = new Set(allowedOrigins);
  return (req, res, next) => {
    if (SAFE_METHODS.has(req.method)) return next();
    if (req.get('x-requested-with') !== 'XMLHttpRequest') {
      return next(forbidden('Request blocked by CSRF protection.'));
    }
    const origin = req.get('origin');
    if (origin && !allowed.has(origin)) return next(forbidden('Request blocked: origin not allowed.'));
    if (!origin) {
      const referer = req.get('referer');
      if (referer) {
        let refOrigin = '';
        try { refOrigin = new URL(referer).origin; } catch { /* invalid referer */ }
        if (!allowed.has(refOrigin)) return next(forbidden('Request blocked: origin not allowed.'));
      }
    }
    next();
  };
}
