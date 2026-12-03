import mongoose from 'mongoose';
import { User, toSessionUser } from '../models/User.js';
import { recordActivity } from '../services/activityService.js';
import { EVALUATION_PERIODS, describeSettingsChanges, describeProfileChanges, validateProfileUpdate } from '../shared.js';
import { badRequest, conflict } from '../utils/httpError.js';
import { ensureObject, number, oneOf, boolean } from '../utils/validate.js';

const SETTING_KEYS = ['evaluationCycle', 'topPerformerThreshold', 'improvementThreshold', 'emailAlerts', 'activityNotifications'];

export const toSettingsDTO = (settings) => Object.fromEntries(SETTING_KEYS.map((k) => [k, settings[k]]));

function readSettings(input, current) {
  if (input === undefined) return {};
  const body = ensureObject(input, 'settings');
  const out = {};
  if (body.evaluationCycle !== undefined) out.evaluationCycle = oneOf(body.evaluationCycle, 'Default Evaluation Period', EVALUATION_PERIODS);
  if (body.topPerformerThreshold !== undefined) out.topPerformerThreshold = number(body.topPerformerThreshold, 'Top Performer Threshold', { min: 0, max: 100 });
  if (body.improvementThreshold !== undefined) out.improvementThreshold = number(body.improvementThreshold, 'Needs Improvement Threshold', { min: 0, max: 100 });
  if (body.emailAlerts !== undefined) out.emailAlerts = boolean(body.emailAlerts, 'Performance Score Alerts');
  if (body.activityNotifications !== undefined) out.activityNotifications = boolean(body.activityNotifications, 'Employee Activity Notifications');
  const top = out.topPerformerThreshold ?? current.topPerformerThreshold;
  const improvement = out.improvementThreshold ?? current.improvementThreshold;
  if (improvement > top) throw badRequest('Needs Improvement Threshold cannot be higher than the Top Performer Threshold.');
  return out;
}

export const settingsController = {
  // GET /api/settings
  async get(req, res) {
    res.json({ settings: toSettingsDTO(req.auth.user.organization.settings) });
  },

  // PUT /api/settings  { settings?: {...}, profile?: { name, email, organization } }
  // Everything is validated BEFORE any write; an invalid profile saves nothing.
  async update(req, res) {
    const body = ensureObject(req.body);
    const user = req.auth.user;
    const organization = user.organization;
    const current = organization.settings.toObject();

    const settingUpdates = readSettings(body.settings, current);

    let profileUpdates = null;
    let changedProfileFields = [];
    if (body.profile !== undefined) {
      const profile = ensureObject(body.profile, 'profile');
      for (const key of ['name', 'email', 'organization']) {
        if (profile[key] !== undefined && typeof profile[key] !== 'string') throw badRequest('Profile fields must be text.');
      }
      try {
        // Same validation rules as the frontend (shared). Duplicate emails across
        // ALL accounts are checked against the database below.
        const result = validateProfileUpdate(toSessionUser(user), profile, []);
        profileUpdates = result.updates;
        changedProfileFields = result.changedFields;
      } catch (err) {
        throw badRequest(err.message);
      }
      if (profileUpdates.name.length > 100 || profileUpdates.organization.length > 120 || profileUpdates.email.length > 254) {
        throw badRequest('Profile fields are too long.');
      }
      // mongoose.trusted: server-written operator, exempt from sanitizeFilter
      if (changedProfileFields.includes('email') && (await User.exists({ email: profileUpdates.email, _id: mongoose.trusted({ $ne: user._id }) }))) {
        throw conflict('Another account already uses this email address.');
      }
    }

    const settingChanges = describeSettingsChanges(current, settingUpdates);
    const profileChanges = describeProfileChanges(changedProfileFields, { organization: profileUpdates?.organization });
    const changes = [...profileChanges, ...settingChanges];

    if (changes.length === 0) {
      return res.json({ changed: false, settings: toSettingsDTO(current), user: toSessionUser(user) });
    }

    // ---- writes (all input already validated) ----
    if (changedProfileFields.includes('name') || changedProfileFields.includes('email')) {
      user.name = profileUpdates.name;
      user.email = profileUpdates.email;
      try {
        await user.save();
      } catch (err) {
        if (err?.code === 11000) throw conflict('Another account already uses this email address.');
        throw err;
      }
    }
    if (changedProfileFields.includes('organization')) organization.name = profileUpdates.organization;
    if (settingChanges.length > 0) organization.settings.set(settingUpdates);
    if (changedProfileFields.includes('organization') || settingChanges.length > 0) await organization.save();

    const activity = await recordActivity(req.auth, {
      type: 'settings',
      title: 'Settings Updated',
      description: `Updated: ${changes.join('; ')}.`,
      badge: 'Settings',
      badgeColor: 'indigo',
    });
    res.json({
      changed: true,
      settings: toSettingsDTO(organization.settings),
      user: toSessionUser(user),
      changedProfileFields,
      activity,
    });
  },
};
