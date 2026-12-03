// Settings, profile, activity log and notification read state (real MongoDB test DB).
import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { Organization } from '../src/models/Organization.js';
import { User } from '../src/models/User.js';
import { resetTestDatabase, startTestServer, stopTestDatabase, signupAdmin, client, employeeInput, uniq } from './helpers.js';

let srv;
before(async () => {
  srv = await startTestServer();
  await resetTestDatabase();
});
after(async () => {
  await srv.close();
  await stopTestDatabase();
});

const snapshot = async (userId, orgId) => JSON.stringify([
  await User.findById(userId).select('+passwordHash').lean(),
  await Organization.findById(orgId).lean(),
]);

describe('settings', () => {
  test('new organizations start with the shared defaults', async () => {
    const { c } = await signupAdmin(srv.url);
    const res = await c.get('/settings');
    assert.deepEqual(res.body.settings, { evaluationCycle: 'Quarterly', topPerformerThreshold: 90, improvementThreshold: 70, emailAlerts: true, activityNotifications: true });
  });

  test('changes are persisted and logged with an accurate message; no-change saves log nothing', async () => {
    const { c } = await signupAdmin(srv.url);
    const res = await c.put('/settings', { settings: { topPerformerThreshold: 85, evaluationCycle: 'Annual' } });
    assert.equal(res.status, 200);
    assert.equal(res.body.changed, true);
    assert.equal(res.body.activity.description, 'Updated: Default evaluation period: Quarterly → Annual; Top performer threshold: 90% → 85%.');
    assert.equal((await c.get('/settings')).body.settings.topPerformerThreshold, 85);
    const count = (await c.get('/activities')).body.activities.length;
    const again = await c.put('/settings', { settings: { topPerformerThreshold: 85, evaluationCycle: 'Annual' } });
    assert.equal(again.body.changed, false);
    assert.equal((await c.get('/activities')).body.activities.length, count);
  });

  test('invalid settings are rejected and nothing changes', async () => {
    const { c, user } = await signupAdmin(srv.url);
    const before = await snapshot(user.id, user.orgId);
    for (const settings of [{ evaluationCycle: 'Monthly' }, { topPerformerThreshold: 150 }, { emailAlerts: 'yes' }, { improvementThreshold: 95 }, { topPerformerThreshold: { $gt: 1 } }]) {
      assert.equal((await c.put('/settings', { settings })).status, 400, JSON.stringify(settings));
    }
    assert.equal(await snapshot(user.id, user.orgId), before);
  });
});

describe('admin profile', () => {
  test('invalid or duplicate profile → rejected and NOTHING is saved (profile or settings)', async () => {
    const other = await signupAdmin(srv.url);
    const { c, user, account } = await signupAdmin(srv.url);
    const before = await snapshot(user.id, user.orgId);
    const base = { name: account.name, email: account.email, organization: account.organization };
    const cases = [
      [{ ...base, name: '' }, 400, /Admin Full Name is required/],
      [{ ...base, email: '' }, 400, /Registered Work Email is required/],
      [{ ...base, email: 'nope' }, 400, /valid work email/],
      [{ ...base, organization: ' ' }, 400, /Organization Name is required/],
      [{ ...base, email: other.account.email.toUpperCase() }, 409, /already uses this email/],
    ];
    for (const [profile, status, message] of cases) {
      const res = await c.put('/settings', { profile, settings: { evaluationCycle: 'Annual' } });
      assert.equal(res.status, status, JSON.stringify(profile));
      assert.match(res.body.error.message, message);
    }
    assert.equal(await snapshot(user.id, user.orgId), before);
  });

  test('email + setting in one save: both persist, login works with the new email only', async () => {
    const { c, user, account } = await signupAdmin(srv.url);
    const newEmail = uniq('renamed');
    const res = await c.put('/settings', { profile: { name: account.name, email: ` ${newEmail.toUpperCase()} `, organization: 'Renamed Org' }, settings: { evaluationCycle: 'Half-Yearly' } });
    assert.equal(res.status, 200);
    assert.equal(res.body.user.email, newEmail);
    assert.equal(res.body.user.organization, 'Renamed Org');
    assert.equal(res.body.user.orgId, user.orgId, 'organization identity unchanged');
    assert.equal(res.body.settings.evaluationCycle, 'Half-Yearly');
    assert.equal(res.body.activity.description, 'Updated: Admin email updated; Organization name changed to "Renamed Org"; Default evaluation period: Quarterly → Half-Yearly.');
    assert.ok(!res.body.activity.description.includes(newEmail), 'email address not written to the log');
    assert.equal((await client(srv.url).post('/auth/login', { email: account.email, password: account.password })).status, 401);
    assert.equal((await client(srv.url).post('/auth/login', { email: newEmail, password: account.password })).status, 200);
    assert.equal((await c.get('/auth/me')).body.user.email, newEmail, 'existing session still valid');
  });
});

describe('activities and notifications', () => {
  test('read state is per user and organization, capped to existing activities', async () => {
    const A = await signupAdmin(srv.url);
    const B = await signupAdmin(srv.url);
    await A.c.post('/employees', employeeInput());
    await A.c.post('/employees', employeeInput());
    await B.c.post('/employees', employeeInput());
    assert.deepEqual((await A.c.get('/notifications/read-state')).body.readIds, []);
    const marked = await A.c.post('/notifications/read-all');
    const actsA = (await A.c.get('/activities')).body.activities;
    assert.deepEqual([...marked.body.readIds].sort(), actsA.map((a) => a.id).sort());
    assert.deepEqual((await B.c.get('/notifications/read-state')).body.readIds, [], 'no leak to another organization');
    const created = await A.c.post('/employees', employeeInput());
    const state = (await A.c.get('/notifications/read-state')).body.readIds;
    assert.ok(!state.includes(created.body.activity.id), 'new activity is unread');
    assert.equal(state.length, actsA.length);
  });

  test('activity list is newest first and capped at 100', async () => {
    const { c } = await signupAdmin(srv.url);
    const emp = (await c.post('/employees', employeeInput({ evaluationDate: '2026-01-01' }))).body.employee;
    for (let i = 0; i < 105; i += 1) await c.post(`/employees/${emp.id}/evaluations`, { score: 50 + (i % 40), period: 'Quarterly', date: '2026-02-01' });
    const acts = (await c.get('/activities')).body.activities;
    assert.equal(acts.length, 100);
    const times = acts.map((a) => Date.parse(a.createdAt));
    assert.ok(times.every((t, i) => i === 0 || t <= times[i - 1]));
    const marked = await c.post('/notifications/read-all');
    assert.equal(marked.body.readIds.length, 100);
  });
});
