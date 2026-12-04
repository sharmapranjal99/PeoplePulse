import bcrypt from 'bcrypt';
import { User } from '../models/User.js';
import { BCRYPT_COST, validatePassword } from '../controllers/authController.js';

// Sets a new password for the account with this email and increments tokenVersion,
// which immediately invalidates every session token issued before (all devices).
// Used by scripts/reset-admin-password.js. Throws if the account does not exist.
export async function resetAdminPassword(email, password) {
  const normalized = String(email || '').trim().toLowerCase();
  validatePassword(password);
  const passwordHash = await bcrypt.hash(password, BCRYPT_COST);
  const result = await User.updateOne({ email: normalized }, { $set: { passwordHash }, $inc: { tokenVersion: 1 } });
  if (result.matchedCount !== 1) throw new Error('No PeoplePulse account uses that email address. Nothing was changed.');
}
