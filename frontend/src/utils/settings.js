// Organization settings rules – how saved settings are interpreted.
//
// Pure functions (no React, no storage) so they can be unit tested.
//
// Storage keys are kept as they are for backward compatibility:
//   evaluationCycle        default period for NEW appraisal forms
//   emailAlerts            in-app performance alerts (the key name is historical;
//                          no email is sent – that requires the future backend)
//   activityNotifications  show activities in the notification bell. Activities are
//                          always recorded; this only controls the bell.

import { DEFAULT_SETTINGS, EVALUATION_PERIODS } from '../data/mockData.js';
import { getLatestValidEvaluation } from './evaluations.js';
import { needsImprovement, resolveThresholds } from './ratings.js';

export const DEFAULT_EVALUATION_CYCLE = 'Quarterly';

// Saved default period if it is one of the allowed periods, otherwise 'Quarterly'.
export function resolveEvaluationCycle(settings) {
  const cycle = settings?.evaluationCycle;
  return EVALUATION_PERIODS.includes(cycle) ? cycle : DEFAULT_EVALUATION_CYCLE;
}

// On unless explicitly turned off (missing values keep the original behaviour).
export const arePerformanceAlertsEnabled = (settings) => settings?.emailAlerts !== false;

export const areActivityNotificationsEnabled = (settings) =>
  settings?.activityNotifications !== false;

// ---------- Settings activity messages (L-2) ----------
// Each setting is compared by its EFFECTIVE value (what the app actually uses), so a
// missing or legacy stored value that behaves the same is not reported as a change.
const onOff = (value) => (value ? 'On' : 'Off');
const percent = (value) => `${value}%`;
const thresholdValue = (settings, key) => {
  const num = Number(settings?.[key]);
  return Number.isFinite(num) ? num : DEFAULT_SETTINGS[key];
};
const SETTING_DESCRIPTORS = [
  { key: 'evaluationCycle', label: 'Default evaluation period', value: resolveEvaluationCycle, format: String },
  { key: 'topPerformerThreshold', label: 'Top performer threshold', value: (s) => thresholdValue(s, 'topPerformerThreshold'), format: percent },
  { key: 'improvementThreshold', label: 'Needs improvement threshold', value: (s) => thresholdValue(s, 'improvementThreshold'), format: percent },
  { key: 'emailAlerts', label: 'Performance score alerts', value: arePerformanceAlertsEnabled, format: onOff },
  { key: 'activityNotifications', label: 'Activity notifications', value: areActivityNotificationsEnabled, format: onOff },
];

/**
 * Human-readable list of settings that would really change when `updates` is
 * merged into `current`, e.g. ["Top performer threshold: 90% → 85%"].
 * Only keys present in `updates` are compared. Empty array = nothing changes.
 */
export function describeSettingsChanges(current, updates) {
  const next = { ...current, ...updates };
  return SETTING_DESCRIPTORS.filter(({ key }) => updates && key in updates).flatMap(({ label, value, format }) => {
    const before = value(current);
    const after = value(next);
    return before === after ? [] : [`${label}: ${format(before)} → ${format(after)}`];
  });
}

/**
 * Messages for changed admin profile fields (names come from updateUserProfile).
 * The email address itself is not written into the activity log.
 */
export function describeProfileChanges(changedFields, values = {}) {
  const fields = Array.isArray(changedFields) ? changedFields : [];
  return [
    fields.includes('name') && 'Admin name updated',
    fields.includes('email') && 'Admin email updated',
    fields.includes('organization') && `Organization name changed to "${String(values.organization ?? '').trim()}"`,
  ].filter(Boolean);
}

const evaluationIds = (employee) =>
  new Set(
    (Array.isArray(employee?.evaluations) ? employee.evaluations : []).map((ev) => String(ev?.id ?? ''))
  );

/**
 * Performance alert for a just-saved appraisal, or null.
 *
 * An alert is raised only when ALL of these hold:
 *   - performance alerts are enabled in settings;
 *   - the newly saved appraisal is the one that now determines the employee's
 *     current score (the latest valid appraisal) – so a backdated appraisal that
 *     does not change the current score never raises an alert;
 *   - that current score is in the Needs Improvement tier (H4 rating rules).
 *
 * @param {object|null} before  employee before the save (null for a new employee)
 * @param {object}      after   employee after the save (with derived score)
 * @param {object}      settings
 * @returns {{ score: number, threshold: number } | null}
 */
export function getPerformanceAlert(before, after, settings) {
  if (!arePerformanceAlertsEnabled(settings)) return null;

  const latest = getLatestValidEvaluation(after?.evaluations);
  if (!latest) return null; // no valid appraisal: nothing to alert on

  // The saved appraisal is the only id in `after` that was not in `before`
  if (evaluationIds(before).has(String(latest.id ?? ''))) return null;

  if (!needsImprovement(latest.score, settings)) return null;
  return { score: latest.score, threshold: resolveThresholds(settings).improvement };
}
