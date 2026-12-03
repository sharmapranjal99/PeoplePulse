import jwt from 'jsonwebtoken';

export const SESSION_COOKIE = 'pp_session';
const SESSION_TTL_SECONDS = 7 * 24 * 60 * 60; // 7 days
const JWT_OPTIONS = { algorithm: 'HS256', issuer: 'peoplepulse-api', audience: 'peoplepulse-web' };

// Token carries only the user id and a version number. Organization and role are
// ALWAYS loaded from the database on each request, never trusted from the token
// or the client. Logging out bumps the version, which invalidates old tokens.
export function signSessionToken(user, secret) {
  return jwt.sign({ sub: String(user._id), ver: user.tokenVersion ?? 0 }, secret, {
    ...JWT_OPTIONS,
    expiresIn: SESSION_TTL_SECONDS,
  });
}

export function verifySessionToken(token, secret) {
  return jwt.verify(token, secret, { ...JWT_OPTIONS, algorithms: ['HS256'] });
}

// development: SameSite=Lax over http://localhost
// production:  Secure + SameSite=None so a separately hosted frontend
//              (different site) can send the cookie; CSRF is covered by
//              middleware/security.js
export function sessionCookieOptions(config) {
  return {
    httpOnly: true,
    secure: config.isProduction,
    sameSite: config.isProduction ? 'none' : 'lax',
    path: '/api',
    maxAge: SESSION_TTL_SECONDS * 1000,
  };
}

export function clearCookieOptions(config) {
  const { maxAge, ...rest } = sessionCookieOptions(config); // eslint-disable-line no-unused-vars
  return rest;
}
