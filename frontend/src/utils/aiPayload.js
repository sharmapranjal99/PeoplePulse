// Anonymized AI payload – the ONLY employee data ever sent to the AI provider.
//
// Shared by the backend (which builds and sends it) and the AI Recommendations
// "Payload" inspector (which shows exactly what is sent). Pure function.
//
// Data minimisation: NO name, email, employee id, manager, location, free-text
// appraisal notes, evaluator names or exact dates are included. Only the
// performance signals needed for development advice are sent.

import { getRatingTier, resolveThresholds } from './ratings.js';
import { getLatestValidEvaluation, sortEvaluationsNewestFirst, isValidEvaluation, getTodayISO } from './evaluations.js';

export const AI_MAX_HISTORY = 8;
export const AI_MAX_SKILLS = 15;

const experienceOf = (emp) => {
  const years = parseFloat(emp?.experienceYears !== undefined ? emp.experienceYears : emp?.experience);
  return Number.isFinite(years) && years > 0 ? Math.round(years * 10) / 10 : 0;
};

export function buildAnonymizedProfile(employee, settings, today = getTodayISO()) {
  const thresholds = resolveThresholds(settings);
  const latest = getLatestValidEvaluation(employee?.evaluations, today);
  const currentScore = latest ? latest.score : Number(employee?.performanceScore) || 0;
  const history = sortEvaluationsNewestFirst(employee?.evaluations)
    .filter((ev) => isValidEvaluation(ev, today))
    .slice(0, AI_MAX_HISTORY)
    .map((ev) => ({ period: ev.period, month: String(ev.date).slice(0, 7), score: ev.score }));

  return {
    department: String(employee?.department || 'Unspecified'),
    jobTitle: String(employee?.role || 'Staff Specialist').slice(0, 100),
    experienceYears: experienceOf(employee),
    currentScore,
    ratingTier: getRatingTier(currentScore, settings),
    ratingThresholds: { topPerformer: thresholds.top, needsImprovement: thresholds.improvement },
    skills: (Array.isArray(employee?.skills) ? employee.skills : [])
      .map((s) => String(s).slice(0, 60))
      .slice(0, AI_MAX_SKILLS),
    appraisalHistoryNewestFirst: history,
  };
}
