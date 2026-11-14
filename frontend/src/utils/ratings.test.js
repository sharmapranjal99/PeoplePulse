// Focused tests for H4: one consistent set of rating rules.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_SETTINGS } from '../data/mockData.js';
import {
  RATING_TIERS,
  RATING_TIER_ORDER,
  EXCEEDING_THRESHOLD,
  resolveThresholds,
  getRatingTier,
  isTopPerformer,
  needsImprovement,
  getRatingBands,
  countByRatingTier,
} from './ratings.js';
import { withDerivedScore } from './evaluations.js';

const { OUTSTANDING, EXCEEDING, MEETS, NEEDS_IMPROVEMENT } = RATING_TIERS;
const ALL_SCORES = Array.from({ length: 1001 }, (_, i) => i / 10); // 0.0 … 100.0

describe('boundaries at default settings (90 / 75 / 70)', () => {
  const cases = [
    [100, OUTSTANDING],
    [90, OUTSTANDING], // exactly the top-performer threshold → inclusive
    [89.9, EXCEEDING],
    [89, EXCEEDING],
    [85, EXCEEDING],
    [75, EXCEEDING], // exactly the Exceeding threshold → inclusive
    [74.9, MEETS],
    [70, MEETS], // exactly the improvement threshold → NOT needs improvement
    [69.9, NEEDS_IMPROVEMENT],
    [60, NEEDS_IMPROVEMENT],
    [0, NEEDS_IMPROVEMENT],
  ];
  for (const [score, tier] of cases) {
    test(`score ${score} → ${tier}`, () => assert.equal(getRatingTier(score), tier));
  }

  test('defaults come from DEFAULT_SETTINGS (no hidden constants besides Exceeding)', () => {
    assert.deepEqual(resolveThresholds(), {
      top: DEFAULT_SETTINGS.topPerformerThreshold,
      exceeding: EXCEEDING_THRESHOLD,
      improvement: DEFAULT_SETTINGS.improvementThreshold,
    });
  });

  test('missing / non-numeric scores are treated as 0 (unchanged behaviour)', () => {
    assert.equal(getRatingTier(undefined), NEEDS_IMPROVEMENT);
    assert.equal(getRatingTier('abc'), NEEDS_IMPROVEMENT);
    assert.equal(getRatingTier('92'), OUTSTANDING);
  });
});

describe('configurable thresholds are respected', () => {
  test('top performer threshold 85: exactly 85 is Outstanding, 84 is Exceeding', () => {
    const settings = { topPerformerThreshold: 85, improvementThreshold: 70 };
    assert.equal(getRatingTier(85, settings), OUTSTANDING);
    assert.equal(getRatingTier(84, settings), EXCEEDING);
    assert.equal(isTopPerformer(85, settings), true);
    assert.equal(isTopPerformer(84.9, settings), false);
  });

  test('top performer threshold 95: 90 is no longer Outstanding', () => {
    const settings = { topPerformerThreshold: 95, improvementThreshold: 70 };
    assert.equal(getRatingTier(90, settings), EXCEEDING);
    assert.equal(getRatingTier(95, settings), OUTSTANDING);
  });

  test('improvement threshold 60: 60 meets expectations, 59 needs improvement', () => {
    const settings = { topPerformerThreshold: 90, improvementThreshold: 60 };
    assert.equal(getRatingTier(60, settings), MEETS);
    assert.equal(getRatingTier(59, settings), NEEDS_IMPROVEMENT);
    assert.equal(needsImprovement(59.9, settings), true);
  });

  test('improvement threshold above 75 pushes the Exceeding boundary up (no overlap)', () => {
    const settings = { topPerformerThreshold: 90, improvementThreshold: 80 };
    assert.deepEqual(resolveThresholds(settings), { top: 90, exceeding: 80, improvement: 80 });
    assert.equal(getRatingTier(79, settings), NEEDS_IMPROVEMENT);
    assert.equal(getRatingTier(80, settings), EXCEEDING);
  });

  test('numeric strings from form inputs are accepted', () => {
    assert.equal(getRatingTier(85, { topPerformerThreshold: '85', improvementThreshold: '70' }), OUTSTANDING);
  });

  test('invalid or inconsistent settings fall back to defaults', () => {
    const defaults = resolveThresholds();
    assert.deepEqual(resolveThresholds({ topPerformerThreshold: 'x', improvementThreshold: null }), defaults);
    assert.deepEqual(resolveThresholds({ topPerformerThreshold: 150, improvementThreshold: -5 }), defaults);
    assert.deepEqual(resolveThresholds({ topPerformerThreshold: 60, improvementThreshold: 80 }), defaults);
    assert.deepEqual(resolveThresholds(undefined), defaults);
  });
});

describe('consistency across all calculations', () => {
  const settingsVariants = [
    DEFAULT_SETTINGS,
    { topPerformerThreshold: 85, improvementThreshold: 70 },
    { topPerformerThreshold: 98, improvementThreshold: 50 },
    { topPerformerThreshold: 80, improvementThreshold: 80 },
  ];

  for (const settings of settingsVariants) {
    const label = `top ${settings.topPerformerThreshold} / improvement ${settings.improvementThreshold}`;

    test(`[${label}] top performer ⇔ Outstanding and needs improvement ⇔ Needs Improvement tier`, () => {
      for (const score of ALL_SCORES) {
        const tier = getRatingTier(score, settings);
        assert.equal(isTopPerformer(score, settings), tier === OUTSTANDING, `score ${score}`);
        assert.equal(needsImprovement(score, settings), tier === NEEDS_IMPROVEMENT, `score ${score}`);
      }
    });

    test(`[${label}] bands partition 0–100 with no gaps or overlaps and match getRatingTier`, () => {
      const bands = getRatingBands(settings);
      assert.deepEqual(bands.map((b) => b.tier), RATING_TIER_ORDER);
      for (const score of ALL_SCORES) {
        const matching = bands.filter((b) =>
          b.tier === OUTSTANDING ? score >= b.min && score <= 100 : score >= b.min && score < b.max
        );
        assert.equal(matching.length, 1, `score ${score} in ${matching.length} bands`);
        assert.equal(matching[0].tier, getRatingTier(score, settings), `score ${score}`);
      }
    });

    test(`[${label}] tier counts (Analytics) equal KPI counts`, () => {
      const employees = ALL_SCORES.map((score, i) => ({ id: `E${i}`, performanceScore: score }));
      const counts = countByRatingTier(employees, settings);
      assert.equal(Object.values(counts).reduce((a, b) => a + b, 0), employees.length);
      assert.equal(counts[OUTSTANDING], employees.filter((e) => isTopPerformer(e.performanceScore, settings)).length);
      assert.equal(counts[NEEDS_IMPROVEMENT], employees.filter((e) => needsImprovement(e.performanceScore, settings)).length);
    });
  }
});

describe('display labels', () => {
  test('default band labels', () => {
    assert.deepEqual(
      getRatingBands().map((b) => [b.tier, b.rangeLabel, b.shortRangeLabel]),
      [
        [OUTSTANDING, '≥ 90%', '90-100%'],
        [EXCEEDING, '75% - 89%', '75-89%'],
        [MEETS, '70% - 74%', '70-74%'],
        [NEEDS_IMPROVEMENT, '< 70%', '<70%'],
      ]
    );
  });

  test('labels follow configured thresholds', () => {
    const bands = getRatingBands({ topPerformerThreshold: 85, improvementThreshold: 60 });
    assert.deepEqual(bands.map((b) => b.rangeLabel), ['≥ 85%', '75% - 84%', '60% - 74%', '< 60%']);
  });

  test('an empty band is labelled "none" instead of an impossible range', () => {
    const bands = getRatingBands({ topPerformerThreshold: 80, improvementThreshold: 80 });
    assert.equal(bands.find((b) => b.tier === EXCEEDING).rangeLabel, 'none');
    assert.equal(bands.find((b) => b.tier === MEETS).rangeLabel, 'none');
  });
});

test('stale stored ratingTier values are ignored and dropped', () => {
  const stored = { id: 'EMP-1', performanceScore: 65, ratingTier: 'Meets Expectations', evaluations: [] };
  const derived = withDerivedScore(stored, '2026-11-15');
  assert.equal('ratingTier' in derived, false);
  assert.equal(getRatingTier(derived.performanceScore), NEEDS_IMPROVEMENT); // 65 < 70 at defaults
});
