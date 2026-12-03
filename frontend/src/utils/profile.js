// Admin profile update rules (Settings > General Profile).
//
// Pure function (no React, no storage) so it can be unit tested. It THROWS a
// user-facing Error for invalid input; callers must validate before changing any
// state or storage, so a failed save leaves the account completely unchanged.
//
// Organization identity: an account's data is stored under its orgId, which never
// changes. Accounts without an orgId (none are created by the current app, but
// stored data could predate it) are keyed by organization NAME, so renaming the
// organization would hide their data - that rename is refused.

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const PROFILE_FIELDS = ['name', 'email', 'organization'];

const normalizeEmail = (value) => String(value ?? '').trim().toLowerCase();

// Same account? Prefer the permanent account id; fall back to email for legacy data.
const isSameAccount = (account, user) =>
  user?.id ? account?.id === user.id : normalizeEmail(account?.email) === normalizeEmail(user?.email);

/**
 * @param {object} currentUser  the signed-in session user
 * @param {{name, email, organization}} fields  submitted values
 * @param {Array} accounts  all registered accounts in this browser
 * @returns {{ updates: {name, email, organization}, changedFields: string[] }}
 * @throws {Error} with a user-facing message when the update is not allowed
 */
export function validateProfileUpdate(currentUser, fields, accounts) {
  if (!currentUser) throw new Error('You must be signed in to update the administrator profile.');

  const updates = {
    name: String(fields?.name ?? '').trim(),
    email: normalizeEmail(fields?.email),
    organization: String(fields?.organization ?? '').trim(),
  };

  if (!updates.name) throw new Error('Admin Full Name is required.');
  if (!updates.email) throw new Error('Registered Work Email is required.');
  if (!EMAIL_PATTERN.test(updates.email)) throw new Error('Please enter a valid work email address.');
  if (!updates.organization) throw new Error('Organization Name is required.');

  const emailTaken = (Array.isArray(accounts) ? accounts : []).some(
    (acc) => acc && !isSameAccount(acc, currentUser) && normalizeEmail(acc.email) === updates.email
  );
  if (emailTaken) throw new Error('Another account already uses this email address.');

  if (!currentUser.orgId && updates.organization !== String(currentUser.organization ?? '').trim()) {
    throw new Error(
      'The organization name cannot be changed for this account because its data is stored under the current name.'
    );
  }

  const changedFields = PROFILE_FIELDS.filter((key) => updates[key] !== String(currentUser[key] ?? ''));
  return { updates, changedFields };
}

export { isSameAccount };
