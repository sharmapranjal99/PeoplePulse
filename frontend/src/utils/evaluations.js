// Performance evaluation rules – single source of truth.
//
// The current performance score of an employee is ALWAYS derived from the
// latest *valid* appraisal, ordered by evaluation date (not by entry order).
//
// Ordering (newest first):
//   1. Evaluation date (YYYY-MM-DD), descending.
//   2. Tie-breaker for the same date: the appraisal RECORDED later wins
//      (recordedAt timestamp, descending). A second review entered for the same
//      day is treated as the correction / final word for that day.
//   3. Final fallback: evaluation id, descending (stable and deterministic).
//
// Valid appraisal: numeric score 0–100, real calendar date, not in the future
// (compared against the user's LOCAL calendar date).
//
// These are pure functions (no React, no storage) so they can be unit tested
// and reused by the future Express backend.

import { EVALUATION_PERIODS } from '../data/mockData.js';
import { createEvaluationId } from './ids.js';

const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

// Local calendar date as YYYY-MM-DD (toISOString() would give the UTC date).
export function getTodayISO(now = new Date()) {
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function isValidISODate(value) {
  if (typeof value !== 'string' || !ISO_DATE_PATTERN.test(value)) return false;
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

// Returns a human-readable reason why an evaluation is invalid, or null if valid.
export function getEvaluationProblem(evaluation, today = getTodayISO()) {
  if (!evaluation || typeof evaluation !== 'object') {
    return 'Evaluation record is missing.';
  }
  const { score, date } = evaluation;
  if (typeof score !== 'number' || !Number.isFinite(score) || score < 0 || score > 100) {
    return 'Performance score must be a number between 0 and 100.';
  }
  if (!isValidISODate(date)) {
    return 'Evaluation date must be a valid calendar date.';
  }
  if (date > today) {
    return 'Evaluation date cannot be in the future.';
  }
  return null;
}

export function isValidEvaluation(evaluation, today = getTodayISO()) {
  return getEvaluationProblem(evaluation, today) === null;
}

// When the appraisal was entered. Legacy records (before recordedAt existed)
// fall back to the millisecond timestamp encoded in their id
// ("eval_<ms>" legacy, or "eval_<ms>_<random>").
function getRecordedAtMs(evaluation) {
  const parsed = Date.parse(evaluation?.recordedAt);
  if (Number.isFinite(parsed)) return parsed;
  const match = /^eval_(\d+)(?:_|$)/.exec(String(evaluation?.id ?? ''));
  return match ? Number(match[1]) : 0;
}

export function compareEvaluationsNewestFirst(a, b) {
  const dateA = isValidISODate(a?.date) ? a.date : '';
  const dateB = isValidISODate(b?.date) ? b.date : '';
  if (dateA !== dateB) return dateA < dateB ? 1 : -1;

  const recordedA = getRecordedAtMs(a);
  const recordedB = getRecordedAtMs(b);
  if (recordedA !== recordedB) return recordedB - recordedA;

  return String(b?.id ?? '').localeCompare(String(a?.id ?? ''));
}

export function sortEvaluationsNewestFirst(evaluations) {
  return Array.isArray(evaluations)
    ? [...evaluations].sort(compareEvaluationsNewestFirst)
    : [];
}

export function getLatestValidEvaluation(evaluations, today = getTodayISO()) {
  return (
    sortEvaluationsNewestFirst(evaluations).find((ev) => isValidEvaluation(ev, today)) || null
  );
}

// Returns a copy of the employee with evaluations sorted newest-first and
// performanceScore derived from the latest valid appraisal.
// If no valid appraisal exists (legacy data only), the stored score is kept.
// The rating tier is NOT stored: it depends on the configurable thresholds and is
// computed at display time (utils/ratings.js). A stale stored ratingTier written
// by earlier versions is dropped here.
export function withDerivedScore(employee, today = getTodayISO()) {
  if (!employee || typeof employee !== 'object') return employee;
  const evaluations = sortEvaluationsNewestFirst(employee.evaluations);
  const latest = getLatestValidEvaluation(evaluations, today);
  const performanceScore = latest ? latest.score : Number(employee.performanceScore) || 0;
  const derived = { ...employee, evaluations, performanceScore };
  delete derived.ratingTier;
  return derived;
}

// Builds and validates a new appraisal. Throws an Error with a user-facing
// message if the input is invalid; nothing is stored in that case.
export function createEvaluation(
  { score, period, date, evaluator, notes } = {},
  { today = getTodayISO(), now = new Date() } = {}
) {
  const numericScore =
    typeof score === 'string' && score.trim() !== '' ? Number(score) : score;
  const evaluationPeriod = period || 'Quarterly';
  if (!EVALUATION_PERIODS.includes(evaluationPeriod)) {
    throw new Error(`Evaluation period must be one of: ${EVALUATION_PERIODS.join(', ')}.`);
  }

  const evaluation = {
    id: createEvaluationId(now),
    score: numericScore,
    period: evaluationPeriod,
    date: date || today,
    evaluator: evaluator || 'HR Administrator',
    notes: notes || '',
    recordedAt: now.toISOString(),
  };

  const problem = getEvaluationProblem(evaluation, today);
  if (problem) throw new Error(problem);
  return evaluation;
}

// Adds an appraisal to an employee's history (history is never discarded)
// and re-derives the current score.
export function addEvaluationToEmployee(employee, evaluation, today = getTodayISO()) {
  const previous = Array.isArray(employee.evaluations) ? employee.evaluations : [];
  // Guarantee the new appraisal's id is unique within this employee's history
  const existingIds = new Set(previous.map((ev) => String(ev?.id ?? '')));
  const safeEvaluation = existingIds.has(String(evaluation.id))
    ? {
        ...evaluation,
        id: createEvaluationId(
          new Date(Date.parse(evaluation.recordedAt) || Date.now()),
          existingIds
        ),
      }
    : evaluation;
  return withDerivedScore({ ...employee, evaluations: [safeEvaluation, ...previous] }, today);
}
