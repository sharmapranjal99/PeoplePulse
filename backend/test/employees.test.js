// Employee CRUD, appraisals, concurrency and organization isolation (real MongoDB test DB).
import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { Employee } from '../src/models/Employee.js';
import { resetTestDatabase, startTestServer, stopTestDatabase, signupAdmin, employeeInput, todayISO } from './helpers.js';

let srv;
let A; // org A admin client
let B; // org B admin client
before(async () => {
  srv = await startTestServer();
  await resetTestDatabase();
  A = await signupAdmin(srv.url, { organization: 'Org A' });
  B = await signupAdmin(srv.url, { organization: 'Org B' });
});
after(async () => {
  await srv.close();
  await stopTestDatabase();
});

describe('employee CRUD', () => {
  test('create returns the frontend shape, derives the score and logs an activity', async () => {
    const res = await A.c.post('/employees', employeeInput({ name: 'Cara Coder', performanceScore: 78, skills: 'React, Kotlin, React' }));
    assert.equal(res.status, 201);
    const e = res.body.employee;
    assert.equal(e.id, 'EMP-0001', 'first employee of a new organization (sequential ids)');
    assert.equal(e.performanceScore, 78);
    assert.equal(e.experience, '3 yrs');
    assert.deepEqual(e.skills, ['React', 'Kotlin'], 'deduplicated');
    assert.equal(e.evaluations.length, 1);
    assert.match(e.evaluations[0].id, /^eval_\d+_[0-9a-f]{32}$/);
    assert.equal(e.manager, 'Test Admin (Direct)');
    assert.ok(!('organization' in e) && !('_id' in e) && !('__v' in e), 'no internal fields');
    assert.equal(res.body.activity.title, 'Employee Enrolled');
    assert.match(res.body.activity.description, /Cara Coder was registered into Engineering with initial score 78% \(Quarterly\)/);
  });

  test('list/get return only this organization’s employees', async () => {
    const created = (await A.c.post('/employees', employeeInput({ name: 'Listed' }))).body.employee;
    const list = await A.c.get('/employees');
    assert.equal(list.status, 200);
    assert.ok(list.body.employees.some((e) => e.id === created.id));
    const listB = await B.c.get('/employees');
    assert.ok(!listB.body.employees.some((e) => e.id === created.id));
    const one = await A.c.get(`/employees/${created.id}`);
    assert.equal(one.body.employee.name, 'Listed');
  });

  test('validation rejects invalid employees and stores nothing', async () => {
    const before = await Employee.countDocuments();
    const cases = [
      [{ name: '' }, /Employee Name is required/],
      [{ email: 'bad' }, /valid/],
      [{ department: 'Space Force' }, /Department must be one of/],
      [{ experience: -1 }, /between 0 and 60/],
      [{ performanceScore: 101 }, /between 0 and 100/],
      [{ performanceScore: 'abc' }, /between 0 and 100/],
      [{ evaluationPeriod: 'Monthly' }, /Evaluation period must be one of/],
      [{ evaluationDate: '2099-01-01' }, /cannot be in the future/],
      [{ evaluationDate: '2026-02-30' }, /valid calendar date/],
      [{ status: 'Fired' }, /Status must be one of/],
      [{ skills: [{ $gt: '' }] }, /unsupported field names|text values/],
    ];
    for (const [over, message] of cases) {
      const res = await A.c.post('/employees', employeeInput(over));
      assert.equal(res.status, 400, JSON.stringify(over));
      assert.match(res.body.error.message, message);
    }
    assert.equal(await Employee.countDocuments(), before);
  });

  test('duplicate email within an organization is rejected; other organizations may reuse it', async () => {
    const input = employeeInput();
    assert.equal((await A.c.post('/employees', input)).status, 201);
    const dup = await A.c.post('/employees', { ...input, email: input.email.toUpperCase(), name: 'Clone' });
    assert.equal(dup.status, 409);
    assert.match(dup.body.error.message, /already registered in this organization/);
    assert.equal((await B.c.post('/employees', input)).status, 201);
  });

  test('20 concurrent creations all succeed with unique ids', async () => {
    const results = await Promise.all(Array.from({ length: 20 }, (_, i) => A.c.post('/employees', employeeInput({ name: `Burst ${i}` }))));
    assert.ok(results.every((r) => r.status === 201), results.map((r) => r.status).join(','));
    const ids = results.map((r) => r.body.employee.id);
    assert.equal(new Set(ids).size, 20);
  });

  test('update changes profile fields only; score and history cannot be overwritten', async () => {
    const e = (await A.c.post('/employees', employeeInput({ performanceScore: 92, experience: 1 }))).body.employee;
    const res = await A.c.put(`/employees/${e.id}`, { role: 'Account Executive', experienceYears: 2, performanceScore: 5, evaluations: [], status: 'On Leave' });
    assert.equal(res.status, 200);
    assert.equal(res.body.employee.role, 'Account Executive');
    assert.equal(res.body.employee.experienceYears, 2);
    assert.equal(res.body.employee.status, 'On Leave');
    assert.equal(res.body.employee.performanceScore, 92);
    assert.equal(res.body.employee.evaluations.length, 1);
    assert.equal(res.body.activity.title, 'Employee Profile Updated');
    const other = (await A.c.post('/employees', employeeInput())).body.employee;
    const dup = await A.c.put(`/employees/${other.id}`, { email: e.email });
    assert.equal(dup.status, 409);
    assert.match(dup.body.error.message, /already taken by another employee/);
  });

  test('delete removes the record and logs an activity; second delete is 404', async () => {
    const e = (await A.c.post('/employees', employeeInput({ name: 'Temp Tina' }))).body.employee;
    const res = await A.c.del(`/employees/${e.id}`);
    assert.equal(res.status, 200);
    assert.equal(res.body.activity.title, 'Employee Record Removed');
    assert.equal((await A.c.del(`/employees/${e.id}`)).status, 404);
    assert.equal((await A.c.get(`/employees/${e.id}`)).status, 404);
  });
});

describe('performance evaluations', () => {
  test('newer appraisal becomes current; backdated does not; future is rejected', async () => {
    const e = (await A.c.post('/employees', employeeInput({ performanceScore: 78 }))).body.employee;
    const newer = await A.c.post(`/employees/${e.id}/evaluations`, { score: 88, period: 'Half-Yearly', date: todayISO() });
    assert.equal(newer.status, 201);
    assert.equal(newer.body.employee.performanceScore, 88, 'same-date later recording wins');
    assert.equal(newer.body.activity.title, 'Performance Review Recorded');
    const backdated = await A.c.post(`/employees/${e.id}/evaluations`, { score: 40, period: 'Quarterly', date: '2026-01-15' });
    assert.equal(backdated.body.employee.performanceScore, 88);
    const future = await A.c.post(`/employees/${e.id}/evaluations`, { score: 10, period: 'Quarterly', date: '2099-06-01' });
    assert.equal(future.status, 400);
    assert.match(future.body.error.message, /cannot be in the future/);
    const history = await A.c.get(`/employees/${e.id}/evaluations`);
    assert.deepEqual(history.body.evaluations.map((ev) => ev.score), [88, 78, 40]);
    assert.equal(history.body.evaluations[0].period, 'Half-Yearly');
  });

  test('6 concurrent appraisals on the same employee are all kept', async () => {
    const e = (await A.c.post('/employees', employeeInput({ performanceScore: 50, evaluationDate: '2026-01-01' }))).body.employee;
    const results = await Promise.all([61, 62, 63, 64, 65, 66].map((score) => A.c.post(`/employees/${e.id}/evaluations`, { score, period: 'Quarterly', date: '2026-03-01' })));
    assert.ok(results.every((r) => r.status === 201), results.map((r) => r.status).join(','));
    const stored = await Employee.findOne({ employeeId: e.id }).lean();
    assert.equal(stored.evaluations.length, 7);
    assert.equal(new Set(stored.evaluations.map((ev) => ev.id)).size, 7);
  });
});

describe('organization isolation', () => {
  test('another organization cannot read, change, delete or appraise an employee', async () => {
    const e = (await A.c.post('/employees', employeeInput({ name: 'Private Person' }))).body.employee;
    assert.equal((await B.c.get(`/employees/${e.id}`)).status, 404);
    assert.equal((await B.c.put(`/employees/${e.id}`, { name: 'Hijacked' })).status, 404);
    assert.equal((await B.c.del(`/employees/${e.id}`)).status, 404);
    assert.equal((await B.c.post(`/employees/${e.id}/evaluations`, { score: 1, period: 'Quarterly', date: todayISO() })).status, 404);
    assert.equal((await B.c.get(`/employees/${e.id}/evaluations`)).status, 404);
    const after = await A.c.get(`/employees/${e.id}`);
    assert.equal(after.body.employee.name, 'Private Person');
    assert.equal(after.body.employee.evaluations.length, 1);
  });

  test('activities are visible only inside their own organization', async () => {
    const actsA = (await A.c.get('/activities')).body.activities;
    const actsB = (await B.c.get('/activities')).body.activities;
    assert.ok(actsA.length > 0 && actsB.length > 0);
    const idsA = new Set(actsA.map((a) => a.id));
    assert.ok(actsB.every((a) => !idsA.has(a.id)));
    assert.ok(actsA.every((a) => a.organization === 'Org A'));
  });

  test('injection attempts in ids are treated as not found', async () => {
    assert.equal((await A.c.get('/employees/%7B%22%24ne%22%3Anull%7D')).status, 404);
    assert.equal((await A.c.get('/employees/EMP-ZZZZ')).status, 404);
  });
});
