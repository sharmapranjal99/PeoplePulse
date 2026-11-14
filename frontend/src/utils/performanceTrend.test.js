// Focused tests for H3: performance trend correctness.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { DEPARTMENTS } from '../data/mockData.js';
import { buildPerformanceTrend, formatTrendDate, ALL_DEPARTMENTS } from './performanceTrend.js';
import { withDerivedScore } from './evaluations.js';

const TODAY = '2026-11-15';
const trend = (employees, department = ALL_DEPARTMENTS) =>
  buildPerformanceTrend(employees, { department, today: TODAY });

let seq = 0;
const ev = (score, date, recordedAt) => ({
  id: `eval_${(seq += 1)}`,
  score,
  date,
  period: 'Quarterly',
  ...(recordedAt ? { recordedAt } : {}),
});
const emp = (name, department, evaluations) => ({ id: `EMP-${name}`, name, department, evaluations });

describe('chronological sorting', () => {
  test('points are sorted by date even when records are stored/entered out of order', () => {
    const { points } = trend([
      emp('B', 'Engineering', [ev(70, '2026-09-30'), ev(60, '2026-01-15')]),
      emp('A', 'Engineering', [ev(80, '2026-03-31'), ev(90, '2026-10-15')]),
    ]);
    assert.deepEqual(points.map((p) => p.date), ['2026-01-15', '2026-03-31', '2026-09-30', '2026-10-15']);
    assert.deepEqual(points.map((p) => p.label), ['15 Jan 2026', '31 Mar 2026', '30 Sep 2026', '15 Oct 2026']);
  });

  test('one point per distinct date (different periods on the same date are not split)', () => {
    const { points } = trend([
      emp('A', 'Engineering', [{ ...ev(80, '2026-06-30'), period: 'Half-Yearly' }]),
      emp('B', 'Engineering', [{ ...ev(60, '2026-06-30'), period: 'Quarterly' }]),
    ]);
    assert.equal(points.length, 1);
    assert.equal(points[0].average, 70);
  });
});

describe('multiple appraisals – consistent with H1 latest-appraisal rule', () => {
  test('each point averages every employee\'s latest valid appraisal as of that date', () => {
    const { points } = trend([
      emp('A', 'Engineering', [ev(80, '2026-01-31'), ev(90, '2026-06-30')]),
      emp('B', 'Sales & Marketing', [ev(60, '2026-03-31')]),
    ]);
    assert.deepEqual(
      points.map((p) => [p.date, p.average]),
      [
        ['2026-01-31', 80], // only A so far
        ['2026-03-31', 70], // A 80 (carried forward), B 60
        ['2026-06-30', 75], // A 90, B 60
      ]
    );
  });

  test('an older appraisal entered later does not alter later points', () => {
    const { points } = trend([emp('A', 'Engineering', [ev(55, '2026-03-31'), ev(82, '2026-09-30')])]);
    assert.deepEqual(points.map((p) => p.average), [55, 82]);
  });

  test('same-date tie-breaker matches H1: the appraisal recorded later wins', () => {
    const { points } = trend([
      emp('A', 'Engineering', [
        ev(79, '2026-09-30', '2026-10-01T10:00:00.000Z'),
        ev(72, '2026-09-30', '2026-10-01T09:00:00.000Z'),
      ]),
    ]);
    assert.equal(points.length, 1);
    assert.equal(points[0].average, 79);
  });

  test('final point equals the average of current (derived) scores', () => {
    const employees = [
      emp('A', 'Engineering', [ev(55, '2026-03-31'), ev(82, '2026-09-30')]),
      emp('B', 'Human Resources', [ev(67, '2026-05-01'), ev(71, '2026-02-01')]),
      emp('C', 'Finance & Operations', [ev(90, '2026-10-01')]),
    ];
    const current = employees.map((e) => withDerivedScore(e, TODAY).performanceScore);
    const expected = Math.round((current.reduce((a, b) => a + b, 0) / current.length) * 10) / 10;
    const { points } = trend(employees);
    assert.equal(points.at(-1).average, expected);
  });

  test('averages keep one decimal place (no integer rounding drift)', () => {
    const { points } = trend([
      emp('A', 'Engineering', [ev(80, '2026-01-01')]),
      emp('B', 'Engineering', [ev(81, '2026-01-01')]),
    ]);
    assert.equal(points[0].average, 80.5);
  });
});

describe('department filters (all configured departments)', () => {
  const employees = DEPARTMENTS.map((dept, i) =>
    emp(`D${i}`, dept, [ev(50 + i * 5, '2026-04-01'), ev(60 + i * 5, '2026-08-01')])
  );

  for (const [i, dept] of DEPARTMENTS.entries()) {
    test(`filter "${dept}" includes only that department`, () => {
      const result = trend(employees, dept);
      assert.deepEqual(result.points.map((p) => p.average), [50 + i * 5, 60 + i * 5]);
      assert.deepEqual(result.departments, [dept]);
    });
  }

  test('"All" exposes a series for every configured department with data', () => {
    const result = trend(employees);
    assert.deepEqual(result.departments, DEPARTMENTS);
    for (const [i, dept] of DEPARTMENTS.entries()) {
      assert.equal(result.points.at(-1).departments[dept], 60 + i * 5);
    }
  });

  test('departments are matched exactly, not by substring', () => {
    const result = trend([emp('X', 'Engineering Ops', [ev(40, '2026-01-01')])], 'Engineering');
    assert.equal(result.points.length, 0);
  });

  test('an employee in an unlisted department counts in the workforce average only', () => {
    const result = trend([
      emp('A', 'Engineering', [ev(80, '2026-01-01')]),
      emp('B', 'Legal', [ev(60, '2026-01-01')]),
    ]);
    assert.equal(result.points[0].average, 70);
    assert.deepEqual(result.departments, ['Engineering']);
  });

  test('a department line has no value before its first appraisal (no fabricated zero)', () => {
    const result = trend([
      emp('A', 'Engineering', [ev(80, '2026-01-01')]),
      emp('B', 'Customer Success', [ev(60, '2026-05-01')]),
    ]);
    assert.equal(result.points[0].departments['Customer Success'], null);
    assert.equal(result.points[1].departments['Customer Success'], 60);
  });
});

describe('single appraisal', () => {
  test('produces exactly one real point and no fabricated Baseline point', () => {
    const { points } = trend([emp('A', 'Engineering', [ev(77, '2026-09-30')])]);
    assert.equal(points.length, 1);
    assert.deepEqual(points[0], {
      date: '2026-09-30',
      label: '30 Sep 2026',
      average: 77,
      departments: { Engineering: 77 },
    });
    assert.ok(!points.some((p) => /baseline/i.test(p.label)));
  });
});

describe('empty and invalid data', () => {
  test('no employees -> no points', () => {
    assert.deepEqual(trend([]), { points: [], departments: [] });
    assert.deepEqual(trend(undefined), { points: [], departments: [] });
  });

  test('employees without any evaluations -> no points (no joinDate/"Initial" placeholder)', () => {
    const result = trend([{ id: 'EMP-1', department: 'Engineering', performanceScore: 70, joinDate: '2026-01-01' }]);
    assert.equal(result.points.length, 0);
  });

  test('selected department with no employees -> no points', () => {
    const result = trend([emp('A', 'Engineering', [ev(80, '2026-01-01')])], 'Human Resources');
    assert.deepEqual(result, { points: [], departments: [] });
  });

  test('future-dated, out-of-range and malformed appraisals are never plotted', () => {
    const result = trend([
      emp('A', 'Engineering', [
        ev(99, '2026-12-01'), // future
        ev(150, '2026-06-01'), // out of range
        ev(70, 'not-a-date'), // malformed
        ev(65, '2026-05-01'), // valid
      ]),
    ]);
    assert.deepEqual(result.points.map((p) => [p.date, p.average]), [['2026-05-01', 65]]);
  });

  test('only invalid appraisals -> no points', () => {
    const result = trend([emp('A', 'Engineering', [ev(99, '2027-01-01')])]);
    assert.equal(result.points.length, 0);
  });
});

test('formatTrendDate is locale-independent', () => {
  assert.equal(formatTrendDate('2026-02-01'), '1 Feb 2026');
});
