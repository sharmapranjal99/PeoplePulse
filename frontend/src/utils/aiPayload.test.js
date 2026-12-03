// Tests for the anonymized AI payload (shared with the backend). Synthetic data only.
// Run with: npm test
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_SETTINGS } from '../data/mockData.js';
import { buildAnonymizedProfile, AI_MAX_HISTORY, AI_MAX_SKILLS } from './aiPayload.js';

const TODAY = '2026-12-03';
const employee = {
  id: 'EMP-1234ABCD',
  name: 'Jane Private',
  email: 'jane.private@example.test',
  manager: 'Boss Person',
  location: 'Mumbai Office',
  department: 'Engineering',
  role: 'Software Engineer',
  experienceYears: 4.25,
  skills: ['React', 'SQL'],
  performanceScore: 64,
  evaluations: [
    { id: 'e3', score: 64, period: 'Quarterly', date: '2026-11-01', evaluator: 'Evaluator Name', notes: 'Private note', recordedAt: '2026-11-01T10:00:00Z' },
    { id: 'e2', score: 72, period: 'Quarterly', date: '2026-08-01', evaluator: 'Evaluator Name', notes: 'Another note', recordedAt: '2026-08-01T10:00:00Z' },
    { id: 'e1', score: 99, period: 'Annual', date: '2027-01-01', evaluator: 'x', notes: 'future (invalid)', recordedAt: '2026-08-01T10:00:00Z' },
  ],
};

describe('buildAnonymizedProfile', () => {
  test('contains only performance signals – no personal or identifying data', () => {
    const p = buildAnonymizedProfile(employee, DEFAULT_SETTINGS, TODAY);
    assert.deepEqual(Object.keys(p).sort(), ['appraisalHistoryNewestFirst', 'currentScore', 'department', 'experienceYears', 'jobTitle', 'ratingThresholds', 'ratingTier', 'skills']);
    const text = JSON.stringify(p);
    for (const secret of ['Jane Private', 'jane.private', 'EMP-1234ABCD', 'Boss Person', 'Mumbai', 'Private note', 'Evaluator Name', '2026-11-01']) {
      assert.ok(!text.includes(secret), secret);
    }
  });

  test('uses the H1/H4 rules: latest valid appraisal, configured tier, month-only history', () => {
    const p = buildAnonymizedProfile(employee, DEFAULT_SETTINGS, TODAY);
    assert.equal(p.currentScore, 64);
    assert.equal(p.ratingTier, 'Needs Improvement');
    assert.deepEqual(p.ratingThresholds, { topPerformer: 90, needsImprovement: 70 });
    assert.deepEqual(p.appraisalHistoryNewestFirst, [
      { period: 'Quarterly', month: '2026-11', score: 64 },
      { period: 'Quarterly', month: '2026-08', score: 72 },
    ], 'future-dated appraisal excluded');
    assert.equal(p.experienceYears, 4.3);
    assert.equal(buildAnonymizedProfile(employee, { ...DEFAULT_SETTINGS, improvementThreshold: 60 }, TODAY).ratingTier, 'Meets Expectations');
  });

  test('caps history and skills; tolerates missing data', () => {
    const many = { ...employee, skills: Array.from({ length: 30 }, (_, i) => `S${i}`), evaluations: Array.from({ length: 20 }, (_, i) => ({ id: `e${i}`, score: 50, period: 'Quarterly', date: `2026-0${(i % 9) + 1}-01`, recordedAt: '2026-01-01T00:00:00Z' })) };
    const p = buildAnonymizedProfile(many, DEFAULT_SETTINGS, TODAY);
    assert.equal(p.appraisalHistoryNewestFirst.length, AI_MAX_HISTORY);
    assert.equal(p.skills.length, AI_MAX_SKILLS);
    const empty = buildAnonymizedProfile({}, undefined, TODAY);
    assert.equal(empty.currentScore, 0);
    assert.deepEqual(empty.skills, []);
    assert.equal(empty.department, 'Unspecified');
  });
});
