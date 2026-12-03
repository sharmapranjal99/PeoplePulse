import { User } from '../models/User.js';
import { SESSION_COOKIE, verifySessionToken } from '../services/tokenService.js';
import { unauthorized } from '../utils/httpError.js';

// Authenticates the request from the HttpOnly session cookie and attaches
// req.auth = { user, userId, organizationId } loaded FROM THE DATABASE.
// Organization and role are never taken from the client.
export function requireAuth(config) {
  return async (req, res, next) => {
    const token = req.cookies?.[SESSION_COOKIE];
    if (!token) return next(unauthorized());

    let payload;
    try {
      payload = verifySessionToken(token, config.jwtSecret);
    } catch {
      return next(unauthorized('Your session has expired. Please log in again.'));
    }

    const user = await User.findById(payload.sub).populate('organization');
    if (!user || !user.organization || (user.tokenVersion ?? 0) !== payload.ver) {
      return next(unauthorized('Your session has expired. Please log in again.'));
    }

    req.auth = { user, userId: user._id, organizationId: user.organization._id };
    next();
  };
}
