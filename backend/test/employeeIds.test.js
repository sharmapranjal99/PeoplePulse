// Sequential employee ids + legacy-id migration (dedicated peoplepulse_test DB only).
import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { Counter } from '../src/models/Counter.js';
import {
  formatEmployeeId,
  parseEmployeeSequence,
  normalizeEmployeeIdParam,
  counterKey,
  planEmployeeIdMigration,
  applyEmployeeIdMigration,
} from '../src/services/employeeIdService.js';
import { resetTestDatabase, startTestServer, stopTestDatabase, signupAdmin, employeeInput, TEST_DB, client } from './helpers.js';

let srv;
before(async () => {
  srv = await startTestServer();
  await resetTestDatabase();
});
after(async () => {
  await srv.close();
  await stopTestDatabase();
});

const create = (admin, over = {}) => admin.c.post('/employees', employeeInput(over));

describe('id format', () => {
  test('formats, parses and normalises ids', () => {
    assert.equal(formatEmployeeId(1), 'EMP-0001');
    assert.equal(formatEmployeeId(9999), 'EMP-9999');
    assert.equal(formatEmployeeId(10000), 'EMP-10000');
    assert.equal(formatEmployeeId(123456), 'EMP-123456');
    assert.throws(() => formatEmployeeId(0));
    assert.equal(parseEmployeeSequence('EMP-0042'), 42);
    assert.equal(parseEmployeeSequence('EMP-10000'), 10000);
    assert.equal(parseEmployeeSequence('EMP-3F9A1C2B'), null, 'legacy hex id is not sequential');
    assert.equal(normalizeEmployeeIdParam(' emp-0007 '), 'EMP-0007');
    assert.equal(normalizeEmployeeIdParam('emp-3f9a1c2b'), 'EMP-3F9A1C2B', 'legacy ids still resolvable');
    for (const bad of ['EMP-12', 'EMP-ZZZZ', 'EMP-', '{"$ne":null}', null, 42]) assert.equal(normalizeEmployeeIdParam(bad), null, String(bad));
  });
});

describe('sequential allocation', () => {
  test('each organization starts at EMP-0001 and counts independently', async () => {
    const A = await signupAdmin(srv.url);
    const B = await signupAdmin(srv.url);
    const a1 = (await create(A)).body.employee.id;
    const a2 = (await create(A)).body.employee.id;
    const b1 = (await create(B)).body.employee.id;
    const a3 = (await create(A)).body.employee.id;
    assert.deepEqual([a1, a2, a3, b1], ['EMP-0001', 'EMP-0002', 'EMP-0003', 'EMP-0001']);
    assert.equal((await B.c.get(`/employees/${a2}`)).status, 404, 'same-looking id in another org is not reachable');
  });

  test('25 concurrent creations get 25 distinct consecutive ids', async () => {
    const A = await signupAdmin(srv.url);
    const results = await Promise.all(Array.from({ length: 25 }, () => create(A)));
    assert.ok(results.every((r) => r.status === 201), results.map((r) => r.status).join(','));
    const ids = results.map((r) => r.body.employee.id).sort();
    assert.deepEqual(ids, Array.from({ length: 25 }, (_, i) => formatEmployeeId(i + 1)));
  });

  test('deleted ids are never reused; numbering survives a server restart', async () => {
    const A = await signupAdmin(srv.url);
    await create(A); await create(A);
    const third = (await create(A)).body.employee.id;
    assert.equal(third, 'EMP-0003');
    assert.equal((await A.c.del(`/employees/${third}`)).status, 200);
    const restarted = await startTestServer(); // new app instance, same database
    try {
      const c = client(restarted.url);
      c.cookie = A.c.cookie;
      const next = await c.post('/employees', employeeInput());
      assert.equal(next.body.employee.id, 'EMP-0004', 'EMP-0003 was deleted but is not reused');
    } finally {
      await restarted.close();
    }
  });

  test('failed creations leave a gap rather than reusing a number', async () => {
    const A = await signupAdmin(srv.url);
    const input = employeeInput();
    const results = await Promise.all([create(A, input), create(A, input), create(A, input)]); // same email
    assert.equal(results.filter((r) => r.status === 201).length, 1);
    assert.ok(results.filter((r) => r.status === 409).length === 2);
    const next = (await create(A)).body.employee.id;
    const counter = await Counter.findById(counterKey(A.user.orgId)).lean();
    assert.equal(parseEmployeeSequence(next), counter.seq, 'next id comes from the counter, after any gap');
    assert.ok(parseEmployeeSequence(next) >= 2);
  });

  test('numbers beyond 9999 work end to end', async () => {
    const A = await signupAdmin(srv.url);
    await Counter.updateOne({ _id: counterKey(A.user.orgId) }, { $set: { seq: 9998 } }, { upsert: true });
    const ids = [(await create(A)).body.employee.id, (await create(A)).body.employee.id];
    assert.deepEqual(ids, ['EMP-9999', 'EMP-10000']);
    assert.equal((await A.c.get('/employees/EMP-10000')).status, 200);
    assert.equal((await A.c.post('/employees/EMP-10000/evaluations', { score: 80, period: 'Quarterly', date: '2026-02-01' })).status, 201);
    assert.equal((await A.c.put('/employees/emp-10000', { role: 'Lead' })).body.employee.role, 'Lead');
  });
});

describe('migration of legacy random ids', () => {
  // Inserts legacy employees directly (as the previous version stored them)
  async function seedLegacy(orgId, rows) {
    const col = mongoose.connection.db.collection('employees');
    const docs = rows.map(([employeeId, createdAt, idHex], i) => ({
      _id: new mongoose.Types.ObjectId(idHex),
      organization: new mongoose.Types.ObjectId(orgId),
      employeeId,
      name: `Legacy Person ${i}`,
      email: `legacy${i}.${employeeId.toLowerCase()}@example.test`,
      department: 'Engineering',
      role: 'Engineer',
      experienceYears: 3,
      status: 'Active',
      manager: 'M',
      location: 'L',
      skills: ['A'],
      joinDate: '2026-01-01',
      evaluations: [{ id: `eval_1_${i}`, score: 70 + i, period: 'Quarterly', date: '2026-01-01', evaluator: 'E', notes: 'n', recordedAt: new Date('2026-01-01T10:00:00Z') }],
      performanceScore: 70 + i,
      createdAt,
      updatedAt: createdAt,
      __v: 0,
    }));
    await col.insertMany(docs);
    return docs;
  }

  test('dry run changes nothing; apply is deterministic, preserves data, initialises the counter, and is idempotent', async () => {
    const A = await signupAdmin(srv.url);
    const t1 = new Date('2026-01-01T09:00:00Z');
    const t2 = new Date('2026-01-02T09:00:00Z');
    // Out of insertion order; two share createdAt t2 → tie broken by _id
    const seeded = await seedLegacy(A.user.orgId, [
      ['EMP-CCCC0003', t2, 'aaaaaaaaaaaaaaaaaaaaaa02'],
      ['EMP-AAAA0001', t1, 'aaaaaaaaaaaaaaaaaaaaaa09'],
      ['EMP-BBBB0002', t2, 'aaaaaaaaaaaaaaaaaaaaaa01'],
    ]);
    const db = mongoose.connection.db;
    assert.equal(db.databaseName, TEST_DB);
    const snapshot = async () => (await db.collection('employees').find({ organization: new mongoose.Types.ObjectId(A.user.orgId) }).sort({ _id: 1 }).toArray());
    const before = await snapshot();

    // legacy ids keep working before migration
    assert.equal((await A.c.get('/employees/EMP-AAAA0001')).status, 200);

    const plan = await planEmployeeIdMigration(db);
    const orgPlan = plan.organizations.find((o) => o.organizationId === A.user.orgId);
    assert.deepEqual(orgPlan.changes.map((c) => [c.from, c.to]), [
      ['EMP-AAAA0001', 'EMP-0001'], // earliest createdAt
      ['EMP-BBBB0002', 'EMP-0002'], // same createdAt as next, smaller _id
      ['EMP-CCCC0003', 'EMP-0003'],
    ]);
    assert.deepEqual(await snapshot(), before, 'dry run changed nothing');

    const result = await applyEmployeeIdMigration(db);
    const mine = result.applied.filter((a) => a.organizationId === A.user.orgId);
    assert.deepEqual(mine.map((a) => [a.from, a.to, a.updated]), orgPlan.changes.map((c) => [c.from, c.to, true]));

    const afterDocs = await snapshot();
    for (const doc of afterDocs) {
      const orig = before.find((b) => String(b._id) === String(doc._id));
      const { employeeId: newId, ...restAfter } = doc;
      const { employeeId: oldId, ...restBefore } = orig;
      assert.deepEqual(restAfter, restBefore, 'every field except employeeId unchanged (incl. _id, appraisals, scores, timestamps, __v)');
      assert.notEqual(newId, oldId);
    }
    assert.equal((await Counter.findById(counterKey(A.user.orgId)).lean()).seq, 3);

    const again = await applyEmployeeIdMigration(db);
    assert.equal(again.applied.filter((a) => a.organizationId === A.user.orgId).length, 0, 'idempotent');
    assert.equal((await planEmployeeIdMigration(db)).totals.toMigrate, 0);

    // app keeps working with migrated ids, and new ids continue the sequence
    assert.equal((await A.c.get('/employees/EMP-0002')).body.employee.name, 'Legacy Person 2');
    assert.equal((await A.c.get('/employees/EMP-BBBB0002')).status, 404);
    assert.equal((await create(A)).body.employee.id, 'EMP-0004');
    assert.equal(seeded.length, 3);
  });

  test('migration running concurrently with employee creation never produces duplicates', async () => {
    const A = await signupAdmin(srv.url);
    const base = new Date('2026-03-01T00:00:00Z');
    await seedLegacy(A.user.orgId, Array.from({ length: 8 }, (_, i) => [`EMP-DD${String(i).padStart(6, '0')}`, new Date(base.getTime() + i * 1000), `bbbbbbbbbbbbbbbbbbbbbb${String(i).padStart(2, '0')}`]));
    const [migration, ...creations] = await Promise.all([
      applyEmployeeIdMigration(mongoose.connection.db),
      ...Array.from({ length: 6 }, () => create(A)),
    ]);
    assert.ok(creations.every((r) => r.status === 201), creations.map((r) => r.status).join(','));
    const ids = (await A.c.get('/employees')).body.employees.map((e) => e.id);
    assert.equal(ids.length, 14);
    assert.equal(new Set(ids).size, 14, 'no duplicate ids');
    assert.ok(ids.every((id) => /^EMP-\d{4,}$/.test(id)), 'everything sequential');
    const max = Math.max(...ids.map(parseEmployeeSequence));
    assert.equal((await Counter.findById(counterKey(A.user.orgId)).lean()).seq, max, 'counter at the highest id');
    assert.equal(migration.updated, 8);
  });
});
