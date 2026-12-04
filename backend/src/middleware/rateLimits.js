import { rateLimit } from 'express-rate-limit';

const message = (text) => ({ error: { code: 'RATE_LIMITED', message: text } });

// Limits are layered so that protection does NOT depend on the client IP being
// correct. Behind proxies (Vercel → Render) the IP Express sees depends on the
// trusted-hop configuration, and a client calling the API directly can fake
// X-Forwarded-For. So:
//   loginAccount   failed logins per TARGET ACCOUNT (email) – cannot be bypassed by
//                  rotating or spoofing IPs; this is the brute-force protection
//   login          failed logins per IP – deliberately looser, so a shared proxy IP
//                  cannot let one attacker lock everyone out
//   registerGlobal sign-ups across ALL clients – backstop that ignores IPs
//   register       sign-ups per IP
//   ai             AI generations per authenticated user (not IP based)
export const DEFAULT_LIMITS = Object.freeze({
  loginAccount: { windowMs: 15 * 60 * 1000, limit: 10 },
  login: { windowMs: 15 * 60 * 1000, limit: 50 },
  registerGlobal: { windowMs: 60 * 60 * 1000, limit: 100 },
  register: { windowMs: 60 * 60 * 1000, limit: 10 },
  ai: { windowMs: 60 * 1000, limit: 6 },
});

const normalizedEmail = (req) => {
  const email = req.body?.email;
  return typeof email === 'string' ? email.trim().toLowerCase().slice(0, 254) : '';
};

export function createRateLimiters(overrides = {}) {
  const limits = { ...DEFAULT_LIMITS, ...overrides };
  const common = { standardHeaders: 'draft-8', legacyHeaders: false };
  const loginMessage = message('Too many failed login attempts. Please wait a few minutes and try again.');
  const registerMessage = message('Too many sign-up attempts. Please try again later.');

  const loginAccount = rateLimit({
    ...common,
    ...limits.loginAccount,
    skipSuccessfulRequests: true, // only failed attempts count
    keyGenerator: (req) => `login-account:${normalizedEmail(req) || 'missing'}`,
    message: loginMessage,
  });
  const loginIp = rateLimit({ ...common, ...limits.login, skipSuccessfulRequests: true, message: loginMessage });
  const registerGlobal = rateLimit({ ...common, ...limits.registerGlobal, keyGenerator: () => 'register-global', message: registerMessage });
  const registerIp = rateLimit({ ...common, ...limits.register, message: registerMessage });

  return {
    login: [loginAccount, loginIp],
    register: [registerGlobal, registerIp],
    ai: rateLimit({
      ...common,
      ...limits.ai,
      keyGenerator: (req) => `user:${req.auth.userId}`, // per authenticated user
      message: message('Too many AI requests. Please wait a minute and try again.'),
    }),
  };
}
