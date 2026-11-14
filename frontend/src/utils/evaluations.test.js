// Focused tests for H1: current score = latest VALID appraisal by evaluation date.
// Run with: npm test   (uses Node's built-in test runner, no extra dependencies)
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import {
  getTodayISO,
  isValidISODate,
  getEvaluationProblem,
  getLatestValidEvaluation,
  sortEvaluationsNewestFirst,
  withDerivedScore,
  createEvaluation,
  addEvaluationToEmployee,
} from './evaluations.js';
import { getRatingTier } from './ratings.js';

const TODAY = '2026-11-15';
let clock = Date.parse('2026-11-15T09:00:00.000Z');
// Each call simulates HR entering an appraisal one minute after the previous one
const enter = (input) =>
  createEvaluation(input, { today: TODAY, now: new Date((clock += 60_000)) });

const baseEmployee = (firstEval) =>
  withDerivedScore({ id: 'EMP-1', name: 'Test Employee', evaluations: [firstEval] }, TODAY);

describe('older appraisal entered AFTER a newer one', () => {
  test('does not replace the current score', () => {
    let emp = baseEmployee(enter({ score: 82, date: '2026-09-30', period: 'Quarterly' }));
    emp = addEvaluationToEmployee(emp, enter({ score: 55, date: '2026-03-31', period: 'Quarterly' }), TODAY);

    assert.equal(emp.performanceScore, 82);
    assert.equal(getRatingTier(emp.performanceScore), 'Exceeding');
    assert.equal('ratingTier' in emp, false); // tier is computed, never stored
    assert.deepEqual(emp.evaluations.map((e) => e.date), ['2026-09-30', '2026-03-31']);
  });
});

describe('newer appraisal entered AFTER an older one', () => {
  test('becomes the current score', () => {
    let emp = baseEmployee(enter({ score: 60, date: '2026-03-31' }));
    emp = addEvaluationToEmployee(emp, enter({ score: 91, date: '2026-06-30' }), TODAY);

    assert.equal(emp.performanceScore, 91);
    assert.equal(getRatingTier(emp.performanceScore), 'Outstanding');
    assert.equal(emp.evaluations[0].date, '2026-06-30');
  });
});

describe('multiple appraisals entered out of order', () => {
  test('latest by date wins and history is sorted newest-first and fully preserved', () => {
    let emp = baseEmployee(enter({ score: 70, date: '2026-06-30', period: 'Half-Yearly' }));
    for (const ev of [
      { score: 50, date: '2025-12-31', period: 'Annual' },
      { score: 88, date: '2026-10-15', period: 'Quarterly' },
      { score: 65, date: '2026-03-31', period: 'Quarterly' },
    ]) {
      emp = addEvaluationToEmployee(emp, enter(ev), TODAY);
    }

    assert.equal(emp.evaluations.length, 4);
    assert.equal(emp.performanceScore, 88);
    assert.deepEqual(
      emp.evaluations.map((e) => e.date),
      ['2026-10-15', '2026-06-30', '2026-03-31', '2025-12-31']
    );
  });

  test('same date: the appraisal recorded later wins (deterministic tie-breaker)', () => {
    let emp = baseEmployee(enter({ score: 72, date: '2026-09-30' }));
    emp = addEvaluationToEmployee(emp, enter({ score: 79, date: '2026-09-30' }), TODAY);
    assert.equal(emp.performanceScore, 79);

    // Order of the stored array must not matter
    const reversed = withDerivedScore({ ...emp, evaluations: [...emp.evaluations].reverse() }, TODAY);
    assert.equal(reversed.performanceScore, 79);
  });

  test('legacy records without recordedAt fall back to the timestamp in their id', () => {
    const sorted = sortEvaluationsNewestFirst([
      { id: 'eval_1000', score: 60, date: '2026-05-01' },
      { id: 'eval_2000', score: 75, date: '2026-05-01' },
    ]);
    assert.equal(sorted[0].id, 'eval_2000');
  });
});

describe('invalid evaluation handling', () => {
  test('future-dated appraisal is rejected on creation', () => {
    assert.throws(() => enter({ score: 90, date: '2026-11-16' }), /cannot be in the future/);
  });

  test('today is allowed', () => {
    assert.equal(enter({ score: 90, date: TODAY }).date, TODAY);
  });

  test('out-of-range, non-numeric and missing scores are rejected (not coerced to 0/100)', () => {
    assert.throws(() => enter({ score: 101, date: '2026-01-01' }), /between 0 and 100/);
    assert.throws(() => enter({ score: -1, date: '2026-01-01' }), /between 0 and 100/);
    assert.throws(() => enter({ score: 'abc', date: '2026-01-01' }), /between 0 and 100/);
    assert.throws(() => enter({ date: '2026-01-01' }), /between 0 and 100/);
  });

  test('impossible calendar dates and unknown periods are rejected', () => {
    assert.throws(() => enter({ score: 80, date: '2026-02-30' }), /valid calendar date/);
    assert.throws(() => enter({ score: 80, date: '15/11/2026' }), /valid calendar date/);
    assert.throws(() => enter({ score: 80, date: '2026-01-01', period: 'Monthly' }), /period must be one of/);
  });

  test('stored invalid/future records stay in history but never become the current score', () => {
    const emp = withDerivedScore(
      {
        id: 'EMP-2',
        performanceScore: 99,
        evaluations: [
          { id: 'eval_3', score: 99, date: '2027-01-01' }, // future (legacy data)
          { id: 'eval_2', score: 150, date: '2026-08-01' }, // out of range
          { id: 'eval_1', score: 68, date: '2026-07-01' }, // valid
        ],
      },
      TODAY
    );
    assert.equal(emp.performanceScore, 68);
    assert.equal(emp.evaluations.length, 3);
    assert.equal(getLatestValidEvaluation(emp.evaluations, TODAY).id, 'eval_1');
  });

  test('a future-dated legacy record counts once its date has arrived', () => {
    const evaluations = [
      { id: 'eval_2', score: 95, date: '2026-12-01' },
      { id: 'eval_1', score: 70, date: '2026-10-01' },
    ];
    assert.equal(getLatestValidEvaluation(evaluations, TODAY).score, 70);
    assert.equal(getLatestValidEvaluation(evaluations, '2026-12-01').score, 95);
  });

  test('getEvaluationProblem returns null for a valid appraisal', () => {
    assert.equal(getEvaluationProblem({ score: 0, date: '2026-01-01' }, TODAY), null);
  });
});

describe('date helpers', () => {
  test('getTodayISO uses the LOCAL calendar date, not UTC', () => {
    const localMidnight = new Date(2026, 10, 15, 0, 30); // 15 Nov 00:30 local time
    assert.equal(getTodayISO(localMidnight), '2026-11-15');
  });

  test('isValidISODate', () => {
    assert.equal(isValidISODate('2024-02-29'), true);
    assert.equal(isValidISODate('2026-02-29'), false);
    assert.equal(isValidISODate(''), false);
    assert.equal(isValidISODate(undefined), false);
  });
});
