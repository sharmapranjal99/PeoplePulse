// Single source of truth for PeoplePulse business rules.
//
// These pure modules (no React, no DOM, no storage) are the SAME tested functions
// the frontend uses, so the API and the UI can never disagree about score
// derivation, appraisal validation, rating tiers, IDs or settings semantics.
// They live in frontend/src/utils and are covered by the frontend unit tests.
export {
  DEPARTMENTS,
  EVALUATION_PERIODS,
  DEFAULT_SETTINGS,
} from '../../frontend/src/data/mockData.js';
export {
  createEvaluation,
  addEvaluationToEmployee,
  withDerivedScore,
  getEvaluationProblem,
  isValidISODate,
  getTodayISO,
} from '../../frontend/src/utils/evaluations.js';
// Appraisal ids only - employee ids are sequential and allocated by the backend
// (services/employeeIdService.js)
export { createEvaluationId } from '../../frontend/src/utils/ids.js';
export { getRatingTier, resolveThresholds } from '../../frontend/src/utils/ratings.js';
export {
  resolveEvaluationCycle,
  describeSettingsChanges,
  describeProfileChanges,
} from '../../frontend/src/utils/settings.js';
export { validateProfileUpdate } from '../../frontend/src/utils/profile.js';
export { buildAnonymizedProfile } from '../../frontend/src/utils/aiPayload.js';
