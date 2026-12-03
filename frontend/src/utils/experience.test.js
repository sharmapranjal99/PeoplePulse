// Focused tests for Batch C (L-4): experience brackets by completed years.
// Run with: npm test   (uses Node's built-in test runner, no extra dependencies)
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { EXPERIENCE_BRACKETS, completedYears, getExperienceBracket, getExperienceValue, countByExperienceBracket } from './experience.js';

describe('completedYears', () => {
  test('rounds down fractional years; invalid/negative become 0', () => {
    const cases = [[0, 0], [1.5, 1], [2.99, 2], [3, 3], [5.5, 5], [10.99, 10], [11, 11], ['4 yrs', 4], ['2.5', 2], [-3, 0], [NaN, 0], [undefined, 0], [null, 0], ['abc', 0], [Infinity, 0]];
    for (const [input, expected] of cases) assert.equal(completedYears(input), expected, String(input));
  });
});

describe('getExperienceBracket – boundaries', () => {
  const cases = [
    [0, '0-2 Yrs (Entry)'],
    [1.5, '0-2 Yrs (Entry)'],
    [2, '0-2 Yrs (Entry)'],
    [2.5, '0-2 Yrs (Entry)'], // previously mis-counted as 3-5
    [2.99, '0-2 Yrs (Entry)'],
    [3, '3-5 Yrs (Mid-Level)'],
    [5, '3-5 Yrs (Mid-Level)'],
    [5.5, '3-5 Yrs (Mid-Level)'], // previously mis-counted as 6-10
    [5.99, '3-5 Yrs (Mid-Level)'],
    [6, '6-10 Yrs (Senior)'],
    [10, '6-10 Yrs (Senior)'],
    [10.5, '6-10 Yrs (Senior)'],
    [10.99, '6-10 Yrs (Senior)'],
    [11, '11+ Yrs (Principal)'],
    [40, '11+ Yrs (Principal)'],
    [-1, '0-2 Yrs (Entry)'],
    [NaN, '0-2 Yrs (Entry)'],
  ];
  for (const [years, label] of cases) {
    test(`${years} → ${label}`, () => assert.equal(getExperienceBracket(years).bracket, label));
  }

  test('brackets are contiguous and use the approved 11+ label', () => {
    for (let i = 1; i < EXPERIENCE_BRACKETS.length; i += 1) {
      assert.equal(EXPERIENCE_BRACKETS[i].min, EXPERIENCE_BRACKETS[i - 1].max + 1);
    }
    assert.equal(EXPERIENCE_BRACKETS.at(-1).bracket, '11+ Yrs (Principal)');
    assert.ok(!EXPERIENCE_BRACKETS.some((b) => b.bracket.startsWith('10+')));
  });
});

describe('countByExperienceBracket', () => {
  test('counts every employee exactly once, keeps order and colours', () => {
    const emps = [
      { experienceYears: 2.5 }, { experienceYears: 0 }, { experience: '4 yrs' }, { experienceYears: 5.5 },
      { experienceYears: 10.5 }, { experienceYears: 11 }, { experienceYears: 25 }, {},
    ];
    const rows = countByExperienceBracket(emps);
    assert.deepEqual(rows.map((r) => r.count), [3, 2, 1, 2]);
    assert.equal(rows.reduce((s, r) => s + r.count, 0), emps.length);
    assert.deepEqual(rows.map((r) => r.fill), ['#06b6d4', '#3b82f6', '#6366f1', '#f59e0b']);
  });

  test('experienceYears takes priority over the "N yrs" text', () => {
    assert.equal(getExperienceValue({ experienceYears: 7, experience: '1 yrs' }), 7);
    assert.equal(getExperienceValue({ experience: '3 yrs' }), '3 yrs');
  });

  test('empty or invalid input gives zero counts for all four brackets', () => {
    assert.deepEqual(countByExperienceBracket([]).map((r) => r.count), [0, 0, 0, 0]);
    assert.deepEqual(countByExperienceBracket(null).map((r) => r.count), [0, 0, 0, 0]);
  });
});
