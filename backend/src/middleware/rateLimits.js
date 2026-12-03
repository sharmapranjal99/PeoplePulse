import { rateLimit } from 'express-rate-limit';

const message = (text) => ({ error: { code: 'RATE_LIMITED', message: text } });

export const DEFAULT_LIMITS = Object.freeze({
  login: { windowMs: 15 * 60 * 1000, limit: 10 }, // failed logins per IP
  register: { windowMs: 60 * 60 * 1000, limit: 10 }, // signups per IP
  ai: { windowMs: 60 * 1000, limit: 6 }, // AI generations per user
});

export function createRateLimiters(limits = DEFAULT_LIMITS) {
  return {
    login: rateLimit({
      ...limits.login,
      standardHeaders: 'draft-8',
      legacyHeaders: false,
      skipSuccessfulRequests: true, // only failed attempts count
      message: message('Too many failed login attempts. Please wait a few minutes and try again.'),
    }),
    register: rateLimit({
      ...limits.register,
      standardHeaders: 'draft-8',
      legacyHeaders: false,
      message: message('Too many sign-up attempts. Please try again later.'),
    }),
    ai: rateLimit({
      ...limits.ai,
      standardHeaders: 'draft-8',
      legacyHeaders: false,
      keyGenerator: (req) => `user:${req.auth.userId}`, // per authenticated user
      message: message('Too many AI requests. Please wait a minute and try again.'),
    }),
  };
}
