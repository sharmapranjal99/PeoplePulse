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

import { EVALUATION_PERIODS } from '../data/mockData.js';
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
