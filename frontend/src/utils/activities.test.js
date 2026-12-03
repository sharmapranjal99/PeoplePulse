// Focused tests for M2: real activity timestamps, legacy recovery, retention limit
// and relative-time display. All data below is synthetic test fixtures.
// Run with: npm test   (uses Node's built-in test runner, no extra dependencies)
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import {
  MAX_ACTIVITIES,
  UNKNOWN_TIME_LABEL,
  isValidTimeMs,
  getActivityTimeMs,
  normalizeActivity,
  limitActivities,
  prependActivity,
  loadActivities,
  formatActivityDateTime,
  formatActivityTime,
  getActivityTimeDisplay,
  pruneReadIds,
  loadReadIds,
} from './activities.js';

const SEC = 1000;
const MIN = 60 * SEC;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;

// Fixed local "now": 3 Dec 2026, 14:05:00 local time
const NOW = new Date(2026, 11, 3, 14, 5, 0).getTime();

const legacy = (ms, extra = {}) => ({
  id: `act_${ms}_ab12`,
  type: 'registration',
  title: 'Employee Enrolled',
  description: 'Test fixture',
  timestamp: 'Just now',
  badge: 'Registration',
  badgeColor: 'blue',
  user: 'Test Admin',
  organization: 'Test Org',
  ...extra,
});

// n synthetic activities, newest first
const makeList = (n) =>
  Array.from({ length: n }, (_, i) => ({
    id: `act_${NOW - i * MIN}_t${i}`,
    createdAt: new Date(NOW - i * MIN).toISOString(),
    title: `Activity ${i}`,
  }));

describe('isValidTimeMs', () => {
  test('accepts the full representable Date range from 1970 onward', () => {
    assert.equal(isValidTimeMs(0), true);
    assert.equal(isValidTimeMs(NOW), true);
    assert.equal(isValidTimeMs(8.64e15), true);
  });

  test('rejects values outside the Date range, negatives and non-numbers', () => {
    assert.equal(isValidTimeMs(8.64e15 + 1), false);
    assert.equal(isValidTimeMs(1e20), false);
    assert.equal(isValidTimeMs(-1), false);
    assert.equal(isValidTimeMs(NaN), false);
    assert.equal(isValidTimeMs(Infinity), false);
    assert.equal(isValidTimeMs('1763145600123'), false);
    assert.equal(isValidTimeMs(null), false);
    assert.equal(isValidTimeMs(undefined), false);
  });
});

describe('getActivityTimeMs – timestamp recovery', () => {
  test('recovers the exact creation time from a legacy id', () => {
    assert.equal(getActivityTimeMs(legacy(1763145600123)), 1763145600123);
  });

  test('a valid createdAt takes priority over the id', () => {
    const createdAt = new Date(NOW).toISOString();
    assert.equal(getActivityTimeMs(legacy(1763145600123, { createdAt })), NOW);
  });

  test('an invalid createdAt falls back to the id', () => {
    for (const createdAt of ['not a date', '', '   ', 12345, null, {}, '+300000-01-01T00:00:00Z']) {
      assert.equal(getActivityTimeMs(legacy(1763145600123, { createdAt })), 1763145600123, String(createdAt));
    }
  });

  test('returns null when neither createdAt nor id gives a valid time', () => {
    assert.equal(getActivityTimeMs({ id: 'custom-id' }), null);
    assert.equal(getActivityTimeMs({ id: 'act__ab12' }), null);
    assert.equal(getActivityTimeMs({ id: 'act_12x_ab12' }), null);
    assert.equal(getActivityTimeMs({ id: 12345 }), null);
    assert.equal(getActivityTimeMs({}), null);
    assert.equal(getActivityTimeMs(null), null);
    assert.equal(getActivityTimeMs('act_1763145600123_ab12'), null);
  });

  test('an id timestamp beyond the Date range is rejected (no Invalid Date)', () => {
    assert.equal(getActivityTimeMs({ id: 'act_99999999999999999999_ab12' }), null);
    assert.equal(getActivityTimeMs({ id: `act_${'9'.repeat(400)}_ab12` }), null); // Number() -> Infinity
  });
});

describe('normalizeActivity', () => {
  test('adds createdAt recovered from the id and keeps every other field', () => {
    const original = legacy(1763145600123);
    const normalized = normalizeActivity(original);
    assert.equal(normalized.createdAt, new Date(1763145600123).toISOString());
    const { createdAt, ...rest } = normalized;
    assert.ok(createdAt);
    assert.deepEqual(rest, original);
  });

  test('does not mutate the input', () => {
    const original = legacy(1763145600123);
    const snapshot = structuredClone(original);
    normalizeActivity(original);
    assert.deepEqual(original, snapshot);
  });

  test('replaces an invalid createdAt with the time recovered from the id', () => {
    const normalized = normalizeActivity(legacy(1763145600123, { createdAt: 'garbage' }));
    assert.equal(normalized.createdAt, new Date(1763145600123).toISOString());
  });

  test('returns the same object when createdAt is already canonical', () => {
    const act = makeList(1)[0];
    assert.equal(normalizeActivity(act), act);
  });

  test('canonicalizes a valid non-ISO createdAt string', () => {
    const act = { id: 'custom', createdAt: '2026-12-03T14:05:00+05:30' };
    assert.equal(normalizeActivity(act).createdAt, '2026-12-03T08:35:00.000Z');
  });

  test('leaves an unrecoverable activity unchanged', () => {
    const act = { id: 'custom', createdAt: 'garbage', title: 'x' };
    assert.equal(normalizeActivity(act), act);
  });
});

describe('retention limit', () => {
  test('MAX_ACTIVITIES is 100', () => {
    assert.equal(MAX_ACTIVITIES, 100);
  });

  test('99 and 100 activities are kept unchanged', () => {
    const list99 = makeList(99);
    const list100 = makeList(100);
    assert.equal(limitActivities(list99), list99);
    assert.equal(limitActivities(list100), list100);
  });

  test('101 activities: the oldest is removed and order is kept', () => {
    const list = makeList(101);
    const limited = limitActivities(list);
    assert.equal(limited.length, 100);
    assert.deepEqual(limited, list.slice(0, 100));
    assert.ok(!limited.includes(list[100]));
  });

  test('prependActivity puts the new activity first and drops the oldest past 100', () => {
    const list = makeList(100);
    const newest = { id: `act_${NOW + MIN}_new`, title: 'Newest' };
    const next = prependActivity(list, newest);
    assert.equal(next.length, 100);
    assert.equal(next[0], newest);
    assert.equal(next[99], list[98]);
    assert.ok(!next.includes(list[99]));
    assert.equal(list.length, 100, 'input list is not mutated');
  });

  test('prependActivity below the limit keeps everything', () => {
    const next = prependActivity(makeList(3), { id: 'x' });
    assert.equal(next.length, 4);
  });

  test('prependActivity tolerates a non-array previous value', () => {
    assert.deepEqual(prependActivity(undefined, { id: 'x' }), [{ id: 'x' }]);
  });
});

describe('loadActivities – backward compatibility', () => {
  test('missing storage gives an empty list', () => {
    assert.deepEqual(loadActivities(null), []);
    assert.deepEqual(loadActivities(''), []);
  });

  test('non-array JSON gives an empty list', () => {
    assert.deepEqual(loadActivities('{"a":1}'), []);
    assert.deepEqual(loadActivities('"text"'), []);
    assert.deepEqual(loadActivities('null'), []);
  });

  test('malformed JSON throws so the caller can fall back to []', () => {
    assert.throws(() => loadActivities('[{broken'));
  });

  test('legacy "Just now" activities get createdAt recovered from their ids', () => {
    const stored = JSON.stringify([legacy(NOW - HOUR), legacy(NOW - DAY)]);
    const loaded = loadActivities(stored);
    assert.equal(loaded[0].createdAt, new Date(NOW - HOUR).toISOString());
    assert.equal(loaded[1].createdAt, new Date(NOW - DAY).toISOString());
    assert.equal(loaded[0].title, 'Employee Enrolled');
  });

  test('non-object entries are dropped; unrecoverable objects are kept', () => {
    const stored = JSON.stringify([null, 5, 'x', [1], legacy(NOW), { id: 'custom', title: 'kept' }]);
    const loaded = loadActivities(stored);
    assert.equal(loaded.length, 2);
    assert.equal(loaded[1].title, 'kept');
  });

  test('stored order is kept and the list is limited to the newest 100', () => {
    const list = makeList(150);
    const loaded = loadActivities(JSON.stringify(list));
    assert.equal(loaded.length, 100);
    assert.deepEqual(loaded.map((a) => a.id), list.slice(0, 100).map((a) => a.id));
  });
});

describe('formatActivityTime – relative labels', () => {
  const cases = [
    [0, 'Just now'],
    [59 * SEC, 'Just now'],
    [60 * SEC, '1 min ago'],
    [5 * MIN, '5 min ago'],
    [59 * MIN + 59 * SEC, '59 min ago'],
    [60 * MIN, '1 hr ago'],
    [23 * HOUR + 59 * MIN, '23 hr ago'],
    [24 * HOUR, '1 day ago'],
    [2 * DAY, '2 days ago'],
    [6 * DAY + 23 * HOUR, '6 days ago'],
  ];
  for (const [elapsed, expected] of cases) {
    test(`${elapsed} ms ago -> "${expected}"`, () => {
      assert.equal(formatActivityTime(NOW - elapsed, NOW), expected);
    });
  }

  test('7 days or older shows the date', () => {
    const ms = new Date(2026, 10, 26, 9, 0).getTime(); // 26 Nov 2026, 7+ days before NOW
    assert.equal(formatActivityTime(ms, NOW), '26 Nov 2026');
    assert.equal(formatActivityTime(new Date(2025, 0, 1).getTime(), NOW), '1 Jan 2025');
  });

  test('future times (clock changes) show "Just now"', () => {
    assert.equal(formatActivityTime(NOW + 5 * MIN, NOW), 'Just now');
    assert.equal(formatActivityTime(NOW + 400 * DAY, NOW), 'Just now');
  });

  test('invalid or unknown times show "Time unknown"', () => {
    for (const value of [null, undefined, NaN, -1, 1e20, '123']) {
      assert.equal(formatActivityTime(value, NOW), UNKNOWN_TIME_LABEL);
    }
  });

  test('extreme but valid dates format without throwing', () => {
    // Epoch 0 is 1 Jan 1970 or 31 Dec 1969 depending on the local time zone
    assert.match(formatActivityTime(0, NOW), /^(1 Jan 1970|31 Dec 1969)$/);
    assert.doesNotThrow(() => formatActivityTime(8.64e15, NOW));
    assert.doesNotThrow(() => formatActivityDateTime(8.64e15));
    assert.doesNotThrow(() => formatActivityDateTime(0));
  });
});

describe('formatActivityDateTime – tooltip text', () => {
  test('exact local date and time', () => {
    assert.equal(formatActivityDateTime(NOW), '3 Dec 2026, 14:05');
    assert.equal(formatActivityDateTime(new Date(2026, 0, 9, 7, 3).getTime()), '9 Jan 2026, 07:03');
  });

  test('null for invalid times', () => {
    assert.equal(formatActivityDateTime(null), null);
    assert.equal(formatActivityDateTime(NaN), null);
    assert.equal(formatActivityDateTime(1e20), null);
  });
});

describe('getActivityTimeDisplay', () => {
  test('legacy activity: label from the id time, tooltip with exact date/time', () => {
    const display = getActivityTimeDisplay(legacy(NOW - 3 * HOUR), NOW);
    assert.deepEqual(display, { label: '3 hr ago', title: '3 Dec 2026, 11:05' });
  });

  test('unrecoverable activity: "Time unknown" and no tooltip', () => {
    assert.deepEqual(getActivityTimeDisplay({ id: 'custom', timestamp: 'Just now' }, NOW), {
      label: UNKNOWN_TIME_LABEL,
      title: undefined,
    });
  });

  test('never displays the stored legacy "Just now" text for old activities', () => {
    const display = getActivityTimeDisplay(legacy(NOW - 2 * DAY), NOW);
    assert.equal(display.label, '2 days ago');
  });
});

describe('pruneReadIds / loadReadIds – persisted notification read status (L-1)', () => {
  const acts = makeList(5); // ids act_<ms>_t0 .. t4

  test('keeps only ids of activities that still exist, in order, without duplicates', () => {
    const ids = [acts[2].id, 'act_123_gone', acts[0].id, acts[2].id, 42, null, acts[4].id];
    assert.deepEqual(pruneReadIds(ids, acts), [acts[2].id, acts[0].id, acts[4].id]);
  });

  test('never keeps more than MAX_ACTIVITIES ids', () => {
    const many = makeList(150);
    const kept = pruneReadIds(many.map((a) => a.id), many);
    assert.equal(kept.length, MAX_ACTIVITIES);
  });

  test('ids from another organization/account are dropped (no shared ids)', () => {
    const otherOrg = makeList(3).map((a) => ({ ...a, id: a.id.replace('_t', '_other') }));
    assert.deepEqual(pruneReadIds(otherOrg.map((a) => a.id), acts), []);
  });

  test('invalid inputs give an empty list', () => {
    assert.deepEqual(pruneReadIds(undefined, acts), []);
    assert.deepEqual(pruneReadIds({ a: 1 }, acts), []);
    assert.deepEqual(pruneReadIds([acts[0].id], null), []);
  });

  test('loadReadIds parses stored JSON and prunes; malformed JSON throws for the caller', () => {
    assert.deepEqual(loadReadIds(null, acts), []);
    assert.deepEqual(loadReadIds(JSON.stringify([acts[1].id, 'missing']), acts), [acts[1].id]);
    assert.deepEqual(loadReadIds('{"not":"an array"}', acts), []);
    assert.throws(() => loadReadIds('[broken', acts));
  });

  test('does not mutate its inputs', () => {
    const ids = [acts[0].id, 'missing'];
    const copy = [...ids];
    pruneReadIds(ids, acts);
    assert.deepEqual(ids, copy);
  });
});
