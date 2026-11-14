// Performance rating rules – the single source of truth for rating tiers,
// top-performer and needs-improvement classification.
//
// Tiers are derived from the organization's configurable settings
// (Settings › Evaluation Settings, which "Directly Controls KPIs & Tiers"):
//
//   Outstanding         score >= topPerformerThreshold   (default 90)
//   Exceeding           score >= EXCEEDING_THRESHOLD     (fixed 75 – the existing rule)
//   Meets Expectations  score >= improvementThreshold    (default 70)
//   Needs Improvement   score <  improvementThreshold
//
// Lower bounds are inclusive (a score of exactly 90 is Outstanding at the default
// settings). "Top Performer" == Outstanding and "Needs Improvement" == the
// Needs Improvement tier, so KPI counts, filters, charts and badges always agree.
//
// Ratings are always computed from the score + current settings; stored
// `ratingTier` values (written by earlier versions) are not used, because they
// would become stale whenever the thresholds change.

import { DEFAULT_SETTINGS } from '../data/mockData.js';

export const RATING_TIERS = Object.freeze({
  OUTSTANDING: 'Outstanding',
  EXCEEDING: 'Exceeding',
  MEETS: 'Meets Expectations',
  NEEDS_IMPROVEMENT: 'Needs Improvement',
});

// Highest tier first
export const RATING_TIER_ORDER = Object.freeze([
  RATING_TIERS.OUTSTANDING,
  RATING_TIERS.EXCEEDING,
  RATING_TIERS.MEETS,
  RATING_TIERS.NEEDS_IMPROVEMENT,
]);

// Not configurable in Settings; unchanged from the original tier rule.
export const EXCEEDING_THRESHOLD = 75;

// Score bar colours used in tables (existing design: purple / blue / rose)
export const RATING_BAR_CLASSES = Object.freeze({
  [RATING_TIERS.OUTSTANDING]: 'bg-purple-600',
  [RATING_TIERS.EXCEEDING]: 'bg-blue-600',
  [RATING_TIERS.MEETS]: 'bg-rose-500',
  [RATING_TIERS.NEEDS_IMPROVEMENT]: 'bg-rose-500',
});

const toThreshold = (value, fallback) => {
  const num = typeof value === 'string' && value.trim() !== '' ? Number(value) : value;
  return typeof num === 'number' && Number.isFinite(num) && num >= 0 && num <= 100 ? num : fallback;
};

// Validated thresholds from settings. Missing/invalid values fall back to the
// defaults; an inconsistent pair (improvement above top performer) falls back
// to both defaults. The Exceeding boundary is kept between the other two.
export function resolveThresholds(settings = DEFAULT_SETTINGS) {
  let top = toThreshold(settings?.topPerformerThreshold, DEFAULT_SETTINGS.topPerformerThreshold);
  let improvement = toThreshold(settings?.improvementThreshold, DEFAULT_SETTINGS.improvementThreshold);
  if (improvement > top) {
    top = DEFAULT_SETTINGS.topPerformerThreshold;
    improvement = DEFAULT_SETTINGS.improvementThreshold;
  }
  const exceeding = Math.min(Math.max(EXCEEDING_THRESHOLD, improvement), top);
  return { top, exceeding, improvement };
}

export function getRatingTier(score, settings = DEFAULT_SETTINGS) {
  const { top, exceeding, improvement } = resolveThresholds(settings);
  const value = Number(score) || 0;
  if (value >= top) return RATING_TIERS.OUTSTANDING;
  if (value >= exceeding) return RATING_TIERS.EXCEEDING;
  if (value >= improvement) return RATING_TIERS.MEETS;
  return RATING_TIERS.NEEDS_IMPROVEMENT;
}

export const isTopPerformer = (score, settings) =>
  getRatingTier(score, settings) === RATING_TIERS.OUTSTANDING;

export const needsImprovement = (score, settings) =>
  getRatingTier(score, settings) === RATING_TIERS.NEEDS_IMPROVEMENT;

const formatRange = (min, maxExclusive) => {
  if (maxExclusive <= min) return null; // empty band (e.g. thresholds set equal)
  return Number.isInteger(min) && Number.isInteger(maxExclusive)
    ? [`${min}% - ${maxExclusive - 1}%`, `${min}-${maxExclusive - 1}%`]
    : [`${min}% - <${maxExclusive}%`, `${min}-<${maxExclusive}%`];
};

// Score bands for each tier (highest first) with display labels, e.g.
//   { tier: 'Exceeding', min: 75, max: 90, rangeLabel: '75% - 89%', shortRangeLabel: '75-89%' }
// `max` is exclusive (Outstanding goes up to and including 100).
export function getRatingBands(settings = DEFAULT_SETTINGS) {
  const { top, exceeding, improvement } = resolveThresholds(settings);
  const [exceedingLabel, exceedingShort] = formatRange(exceeding, top) || ['none', 'none'];
  const [meetsLabel, meetsShort] = formatRange(improvement, exceeding) || ['none', 'none'];
  return [
    { tier: RATING_TIERS.OUTSTANDING, min: top, max: 100, rangeLabel: `≥ ${top}%`, shortRangeLabel: `${top}-100%` },
    { tier: RATING_TIERS.EXCEEDING, min: exceeding, max: top, rangeLabel: exceedingLabel, shortRangeLabel: exceedingShort },
    { tier: RATING_TIERS.MEETS, min: improvement, max: exceeding, rangeLabel: meetsLabel, shortRangeLabel: meetsShort },
    { tier: RATING_TIERS.NEEDS_IMPROVEMENT, min: 0, max: improvement, rangeLabel: `< ${improvement}%`, shortRangeLabel: `<${improvement}%` },
  ];
}

// Number of employees in each tier (all four tiers always present)
export function countByRatingTier(employees, settings = DEFAULT_SETTINGS) {
  const counts = Object.fromEntries(RATING_TIER_ORDER.map((tier) => [tier, 0]));
  for (const emp of Array.isArray(employees) ? employees : []) {
    counts[getRatingTier(emp?.performanceScore, settings)] += 1;
  }
  return counts;
}
