// Focused tests for M3: settings that now affect real behaviour.
// All data below is synthetic test fixtures.
// Run with: npm test   (uses Node's built-in test runner, no extra dependencies)
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_SETTINGS, EVALUATION_PERIODS } from '../data/mockData.js';
import { addEvaluationToEmployee, withDerivedScore } from './evaluations.js';
import {
  DEFAULT_EVALUATION_CYCLE,
  resolveEvaluationCycle,
  arePerformanceAlertsEnabled,
  areActivityNotificationsEnabled,
  getPerformanceAlert,
  describeSettingsChanges,
  describeProfileChanges,
} from './settings.js';

const TODAY = '2026-12-03';

const appraisal = (id, score, date, recordedAt = `${date}T10:00:00.000Z`) => ({
  id,
  score,
  period: 'Quarterly',
  date,
  evaluator: 'Test Admin',
  notes: '',
  recordedAt,
});

const employee = (evaluations, extra = {}) =>
  withDerivedScore({ id: 'EMP-TEST0001', name: 'Test Employee', evaluations, ...extra }, TODAY);

// Simulates recordEvaluation: returns [before, after]
const save = (before, newAppraisal) => [before, addEvaluationToEmployee(before, newAppraisal, TODAY)];

describe('DEFAULT_SETTINGS', () => {
  test('includes activityNotifications: true', () => {
    assert.equal(DEFAULT_SETTINGS.activityNotifications, true);
  });

  test('no longer contains the unused weeklyReport or apiEndpoint settings', () => {
    assert.equal('weeklyReport' in DEFAULT_SETTINGS, false);
    assert.equal('apiEndpoint' in DEFAULT_SETTINGS, false);
  });

  test('default evaluation cycle is a valid period', () => {
    assert.ok(EVALUATION_PERIODS.includes(DEFAULT_SETTINGS.evaluationCycle));
  });
});

describe('resolveEvaluationCycle', () => {
  test('returns each valid configured period', () => {
    for (const period of EVALUATION_PERIODS) {
      assert.equal(resolveEvaluationCycle({ evaluationCycle: period }), period);
    }
  });

  test('missing or invalid values fall back to Quarterly', () => {
    for (const value of [undefined, null, '', 'Monthly', 'annual', 3, {}, ['Annual']]) {
      assert.equal(resolveEvaluationCycle({ evaluationCycle: value }), DEFAULT_EVALUATION_CYCLE, String(value));
    }
    assert.equal(resolveEvaluationCycle(undefined), 'Quarterly');
    assert.equal(resolveEvaluationCycle(null), 'Quarterly');
  });
});

describe('toggles default to on unless explicitly false', () => {
  test('arePerformanceAlertsEnabled', () => {
    assert.equal(arePerformanceAlertsEnabled({ emailAlerts: true }), true);
    assert.equal(arePerformanceAlertsEnabled({}), true);
    assert.equal(arePerformanceAlertsEnabled(undefined), true);
    assert.equal(arePerformanceAlertsEnabled({ emailAlerts: false }), false);
  });

  test('areActivityNotificationsEnabled', () => {
    assert.equal(areActivityNotificationsEnabled({ activityNotifications: true }), true);
    assert.equal(areActivityNotificationsEnabled({}), true);
    assert.equal(areActivityNotificationsEnabled(undefined), true);
    assert.equal(areActivityNotificationsEnabled({ activityNotifications: false }), false);
  });
});

describe('getPerformanceAlert – new employee (initial appraisal)', () => {
  test('alerts when the initial score is below the threshold', () => {
    const after = employee([appraisal('eval_1_a', 60, '2026-11-01')]);
    assert.deepEqual(getPerformanceAlert(null, after, DEFAULT_SETTINGS), { score: 60, threshold: 70 });
  });

  test('threshold boundary: 69 alerts, 70 does not (H4 inclusive lower bound)', () => {
    assert.ok(getPerformanceAlert(null, employee([appraisal('e', 69, '2026-11-01')]), DEFAULT_SETTINGS));
    assert.equal(getPerformanceAlert(null, employee([appraisal('e', 70, '2026-11-01')]), DEFAULT_SETTINGS), null);
    assert.equal(getPerformanceAlert(null, employee([appraisal('e', 95, '2026-11-01')]), DEFAULT_SETTINGS), null);
  });

  test('uses the configured threshold', () => {
    const settings = { ...DEFAULT_SETTINGS, improvementThreshold: 60 };
    assert.equal(getPerformanceAlert(null, employee([appraisal('e', 65, '2026-11-01')]), settings), null);
    assert.deepEqual(getPerformanceAlert(null, employee([appraisal('e', 55, '2026-11-01')]), settings), {
      score: 55,
      threshold: 60,
    });
  });

  test('no alert when performance alerts are turned off', () => {
    const settings = { ...DEFAULT_SETTINGS, emailAlerts: false };
    assert.equal(getPerformanceAlert(null, employee([appraisal('e', 10, '2026-11-01')]), settings), null);
  });
});

describe('getPerformanceAlert – recording an appraisal', () => {
  test('alerts when the new latest appraisal leaves the current score below the threshold', () => {
    const [before, after] = save(employee([appraisal('eval_1_a', 85, '2026-09-01')]), appraisal('eval_2_b', 62, '2026-11-01'));
    assert.equal(after.performanceScore, 62);
    assert.deepEqual(getPerformanceAlert(before, after, DEFAULT_SETTINGS), { score: 62, threshold: 70 });
  });

  test('alerts again for an employee who stays below the threshold', () => {
    const [before, after] = save(employee([appraisal('eval_1_a', 60, '2026-09-01')]), appraisal('eval_2_b', 65, '2026-11-01'));
    assert.deepEqual(getPerformanceAlert(before, after, DEFAULT_SETTINGS), { score: 65, threshold: 70 });
  });

  test('no alert when the new appraisal brings the score to or above the threshold', () => {
    const [before, after] = save(employee([appraisal('eval_1_a', 50, '2026-09-01')]), appraisal('eval_2_b', 80, '2026-11-01'));
    assert.equal(getPerformanceAlert(before, after, DEFAULT_SETTINGS), null);
  });

  test('backdated low appraisal that does not change the current score: no alert', () => {
    const [before, after] = save(employee([appraisal('eval_1_a', 90, '2026-11-01')]), appraisal('eval_2_b', 40, '2026-06-01'));
    assert.equal(after.performanceScore, 90);
    assert.equal(getPerformanceAlert(before, after, DEFAULT_SETTINGS), null);
  });

  test('backdated low appraisal while the current score is already low: still no alert (not caused by this save)', () => {
    const [before, after] = save(employee([appraisal('eval_1_a', 55, '2026-11-01')]), appraisal('eval_2_b', 40, '2026-06-01'));
    assert.equal(after.performanceScore, 55);
    assert.equal(getPerformanceAlert(before, after, DEFAULT_SETTINGS), null);
  });

  test('same-date correction recorded later becomes current and alerts', () => {
    const [before, after] = save(
      employee([appraisal('eval_1_a', 80, '2026-11-01', '2026-11-01T09:00:00.000Z')]),
      appraisal('eval_2_b', 60, '2026-11-01', '2026-11-01T15:00:00.000Z')
    );
    assert.equal(after.performanceScore, 60);
    assert.ok(getPerformanceAlert(before, after, DEFAULT_SETTINGS));
  });

  test('legacy employee with no valid appraisals: only the new valid appraisal counts', () => {
    const legacy = employee([], { performanceScore: 30 }); // stored score, no valid history
    assert.equal(getPerformanceAlert(legacy, legacy, DEFAULT_SETTINGS), null);
    const [before, after] = save(legacy, appraisal('eval_2_b', 85, '2026-11-01'));
    assert.equal(getPerformanceAlert(before, after, DEFAULT_SETTINGS), null);
  });

  test('employee with only invalid (future-dated) appraisals: no alert', () => {
    const futureOnly = employee([appraisal('eval_1_a', 20, '2027-05-01')], { performanceScore: 20 });
    assert.equal(getPerformanceAlert(null, futureOnly, DEFAULT_SETTINGS), null);
  });

  test('still detects the saved appraisal if its id had to be regenerated on collision', () => {
    const before = employee([appraisal('eval_dup', 85, '2026-09-01')]);
    const after = addEvaluationToEmployee(before, appraisal('eval_dup', 50, '2026-11-01'), TODAY);
    assert.equal(after.performanceScore, 50);
    assert.deepEqual(getPerformanceAlert(before, after, DEFAULT_SETTINGS), { score: 50, threshold: 70 });
  });

  test('no alert when performance alerts are turned off', () => {
    const [before, after] = save(employee([appraisal('eval_1_a', 85, '2026-09-01')]), appraisal('eval_2_b', 40, '2026-11-01'));
    assert.equal(getPerformanceAlert(before, after, { ...DEFAULT_SETTINGS, emailAlerts: false }), null);
  });
});

describe('describeSettingsChanges – accurate activity messages (L-2)', () => {
  test('no changes → empty list', () => {
    assert.deepEqual(describeSettingsChanges(DEFAULT_SETTINGS, { ...DEFAULT_SETTINGS }), []);
    assert.deepEqual(describeSettingsChanges(DEFAULT_SETTINGS, {}), []);
  });

  test('describes each changed setting with before → after', () => {
    const changes = describeSettingsChanges(DEFAULT_SETTINGS, {
      evaluationCycle: 'Annual',
      topPerformerThreshold: 85,
      improvementThreshold: 65,
      emailAlerts: false,
      activityNotifications: false,
    });
    assert.deepEqual(changes, [
      'Default evaluation period: Quarterly → Annual',
      'Top performer threshold: 90% → 85%',
      'Needs improvement threshold: 70% → 65%',
      'Performance score alerts: On → Off',
      'Activity notifications: On → Off',
    ]);
  });

  test('only keys present in the update are compared', () => {
    assert.deepEqual(describeSettingsChanges({ ...DEFAULT_SETTINGS, emailAlerts: false }, { topPerformerThreshold: 90 }), []);
  });

  test('compares effective values: number vs numeric string, missing toggles, invalid period', () => {
    assert.deepEqual(describeSettingsChanges({ ...DEFAULT_SETTINGS, topPerformerThreshold: '90' }, { topPerformerThreshold: 90 }), []);
    assert.deepEqual(describeSettingsChanges({ evaluationCycle: 'Quarterly' }, { emailAlerts: true, activityNotifications: true }), []);
    assert.deepEqual(describeSettingsChanges({ evaluationCycle: 'Monthly' }, { evaluationCycle: 'Quarterly' }), []);
    assert.deepEqual(describeSettingsChanges({ evaluationCycle: 'Monthly' }, { evaluationCycle: 'Annual' }), ['Default evaluation period: Quarterly → Annual']);
  });

  test('restoring defaults from customised settings lists every reverted value', () => {
    const custom = { ...DEFAULT_SETTINGS, evaluationCycle: 'Half-Yearly', emailAlerts: false };
    assert.deepEqual(describeSettingsChanges(custom, DEFAULT_SETTINGS), [
      'Default evaluation period: Half-Yearly → Quarterly',
      'Performance score alerts: Off → On',
    ]);
  });
});

describe('describeProfileChanges (L-2)', () => {
  test('messages per changed profile field; email address is not logged', () => {
    assert.deepEqual(describeProfileChanges([], {}), []);
    assert.deepEqual(describeProfileChanges(['name']), ['Admin name updated']);
    assert.deepEqual(describeProfileChanges(['email'], { email: 'secret@example.test' }), ['Admin email updated']);
    assert.deepEqual(describeProfileChanges(['name', 'email', 'organization'], { organization: '  New Org ' }), [
      'Admin name updated',
      'Admin email updated',
      'Organization name changed to "New Org"',
    ]);
    assert.deepEqual(describeProfileChanges(undefined), []);
  });
});
