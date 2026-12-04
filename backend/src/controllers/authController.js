import bcrypt from 'bcrypt';
import { Organization } from '../models/Organization.js';
import { User, toSessionUser } from '../models/User.js';
import { SESSION_COOKIE, signSessionToken, sessionCookieOptions, clearCookieOptions, verifySessionToken } from '../services/tokenService.js';
import { badRequest, conflict, unauthorized } from '../utils/httpError.js';
import { ensureObject, string, email as emailField } from '../utils/validate.js';

export const BCRYPT_COST = 12;
export const PASSWORD_MIN = 8;
const PASSWORD_MAX_BYTES = 72; // bcrypt ignores bytes beyond 72
const INVALID_CREDENTIALS = 'Invalid email or password. Please verify your credentials.';
// Pre-computed hash used when the email does not exist, so a failed login takes
// the same time either way (no account-existence timing leak).
const DUMMY_HASH = bcrypt.hashSync('peoplepulse-timing-equaliser', BCRYPT_COST);

export function validatePassword(value) {
  if (typeof value !== 'string' || value.length === 0) throw badRequest('Password is required.');
  if (value.length < PASSWORD_MIN) throw badRequest(`Password must be at least ${PASSWORD_MIN} characters long.`);
  if (Buffer.byteLength(value, 'utf8') > PASSWORD_MAX_BYTES) throw badRequest('Password is too long (maximum 72 bytes).');
  return value;
}

function setSessionCookie(res, user, config) {
  res.cookie(SESSION_COOKIE, signSessionToken(user, config.jwtSecret), sessionCookieOptions(config));
}

export const authController = (config) => ({
  // POST /api/auth/register - creates a NEW isolated organization + its admin
  async register(req, res) {
    const body = ensureObject(req.body);
    const name = string(body.name, 'Full Name', { required: true, max: 100 });
    const email = emailField(body.email, 'Work Email');
    const organizationName = string(body.organization, 'Organization Name', { required: true, max: 120 });
    const password = validatePassword(body.password);
    if (body.confirmPassword !== undefined && body.confirmPassword !== password) {
      throw badRequest('Password and Confirm Password do not match.');
    }

    if (await User.exists({ email })) throw conflict('An account with this email address already exists. Please log in.');

    const passwordHash = await bcrypt.hash(password, BCRYPT_COST);
    const organization = await Organization.create({ name: organizationName });
    let user;
    try {
      user = await User.create({ name, email, passwordHash, organization: organization._id, lastLoginAt: new Date() });
    } catch (err) {
      await Organization.deleteOne({ _id: organization._id }); // no orphan organization
      if (err?.code === 11000) throw conflict('An account with this email address already exists. Please log in.');
      throw err;
    }
    user.organization = organization;
    setSessionCookie(res, user, config);
    res.status(201).json({ user: toSessionUser(user) });
  },

  // POST /api/auth/login
  async login(req, res) {
    const body = ensureObject(req.body);
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    const password = typeof body.password === 'string' ? body.password : '';
    if (!email || !password) throw badRequest('Please provide both your work email and password.');

    const user = await User.findOne({ email }).select('+passwordHash').populate('organization');
    const ok = await bcrypt.compare(password, user?.passwordHash ?? DUMMY_HASH);
    if (!user || !ok || !user.organization) throw unauthorized(INVALID_CREDENTIALS);

    user.lastLoginAt = new Date();
    await user.save();
    setSessionCookie(res, user, config);
    res.json({ user: toSessionUser(user) });
  },

  // POST /api/auth/logout - always succeeds; revokes the token if it is valid
  async logout(req, res) {
    const token = req.cookies?.[SESSION_COOKIE];
    if (token) {
      try {
        const payload = verifySessionToken(token, config.jwtSecret);
        await User.updateOne({ _id: payload.sub, tokenVersion: payload.ver }, { $inc: { tokenVersion: 1 } });
      } catch { /* already invalid/expired: nothing to revoke */ }
    }
    res.clearCookie(SESSION_COOKIE, clearCookieOptions(config));
    res.json({ ok: true });
  },

  // GET /api/auth/me - session restoration
  async me(req, res) {
    res.json({ user: toSessionUser(req.auth.user) });
  },
});
