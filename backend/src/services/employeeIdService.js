// Sequential, organization-scoped employee IDs: EMP-0001, EMP-0002, ... EMP-9999,
// EMP-10000, ... Numbers are allocated atomically from a persistent MongoDB counter
// per organization, so concurrent requests can never receive the same number,
// numbering survives restarts, and allocated numbers are never reused (gaps are
// allowed when a creation fails or an employee is deleted).
import mongoose from 'mongoose';
import { Counter } from '../models/Counter.js';

export const EMPLOYEE_ID_PREFIX = 'EMP-';
const SEQUENTIAL_PATTERN = /^EMP-(\d{4,})$/;
// Accepted for lookups: sequential ids, plus legacy random ids (8 hex) until migrated
export const EMPLOYEE_ID_PATTERN = /^EMP-(\d{4,}|[0-9A-F]{8})$/;

export const counterKey = (organizationId) => `employeeId:${String(organizationId)}`;

export function formatEmployeeId(n) {
  if (!Number.isSafeInteger(n) || n < 1) throw new Error('Employee sequence number must be a positive integer.');
  return `${EMPLOYEE_ID_PREFIX}${String(n).padStart(4, '0')}`;
}

// Sequence number of a sequential id, or null (legacy/invalid ids)
export function parseEmployeeSequence(id) {
  const match = SEQUENTIAL_PATTERN.exec(String(id ?? ''));
  if (!match) return null;
  const n = Number(match[1]);
  return Number.isSafeInteger(n) && n >= 1 ? n : null;
}

export const isSequentialEmployeeId = (id) => parseEmployeeSequence(id) !== null;

// Normalises a client-supplied id for lookups; returns null when it cannot exist
export function normalizeEmployeeIdParam(id) {
  if (typeof id !== 'string') return null;
  const upper = id.trim().toUpperCase();
  return EMPLOYEE_ID_PATTERN.test(upper) ? upper : null;
}

// Atomically reserves `count` consecutive numbers for an organization and returns
// the first one. A single findOneAndUpdate with $inc + upsert is atomic in MongoDB.
export async function reserveEmployeeNumbers(organizationId, count = 1, { session } = {}) {
  const doc = await Counter.findOneAndUpdate(
    { _id: counterKey(organizationId) },
    { $inc: { seq: count } },
    { upsert: true, returnDocument: 'after', session }
  ).lean();
  return doc.seq - count + 1;
}

export async function allocateEmployeeId(organizationId) {
  return formatEmployeeId(await reserveEmployeeNumbers(organizationId, 1));
}

// ---------------------------------------------------------------------------
// Migration: legacy random ids → sequential ids (deterministic + idempotent)
// ---------------------------------------------------------------------------
// Works on a raw MongoDB Db handle (native driver) so documents are changed in
// exactly one field - employeeId - with no Mongoose defaults, timestamps or
// version bumps. Plan:
//   1. Per organization, select employees whose id is NOT yet sequential, ordered
//      by createdAt then _id (deterministic tie-breaker).
//   2. Reserve a block of numbers for them with ONE atomic $inc on the same counter
//      that employee creation uses (after first raising the counter to the highest
//      sequential id already present), so a concurrent creation can never receive
//      a number the migration uses, and vice versa.
//   3. Update each employee with a conditional update (only if its id is still the
//      legacy value), so re-running or racing is harmless.
// Re-running after success finds nothing to migrate (idempotent).

const byCreation = (a, b) => {
  const ta = a.createdAt instanceof Date ? a.createdAt.getTime() : 0;
  const tb = b.createdAt instanceof Date ? b.createdAt.getTime() : 0;
  return ta - tb || String(a._id).localeCompare(String(b._id));
};

/**
 * Builds the migration plan without changing anything.
 * @param {import('mongodb').Db} db
 * @returns {Promise<{ organizations: Array, totals: object }>}
 */
export async function planEmployeeIdMigration(db) {
  const employees = await db.collection('employees')
    .find({}, { projection: { _id: 1, organization: 1, employeeId: 1, createdAt: 1 } })
    .toArray();
  const counters = await db.collection('counters').find({ _id: { $regex: '^employeeId:' } }).toArray();
  const counterByOrg = new Map(counters.map((c) => [c._id.slice('employeeId:'.length), c.seq]));

  const groups = new Map();
  for (const e of employees) {
    const key = String(e.organization);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(e);
  }

  const organizations = [];
  for (const [organizationId, list] of groups) {
    list.sort(byCreation);
    const sequential = list.filter((e) => isSequentialEmployeeId(e.employeeId));
    const legacy = list.filter((e) => !isSequentialEmployeeId(e.employeeId));
    const maxSequential = sequential.reduce((m, e) => Math.max(m, parseEmployeeSequence(e.employeeId)), 0);
    const counterBefore = counterByOrg.get(organizationId) ?? 0;
    const start = Math.max(maxSequential, counterBefore) + 1;
    organizations.push({
      organizationId,
      employees: list.length,
      alreadySequential: sequential.length,
      toMigrate: legacy.length,
      counterBefore,
      counterAfter: Math.max(maxSequential, counterBefore) + legacy.length,
      changes: legacy.map((e, i) => ({
        _id: String(e._id),
        createdAt: e.createdAt instanceof Date ? e.createdAt.toISOString() : null,
        from: e.employeeId,
        to: formatEmployeeId(start + i),
      })),
    });
  }
  organizations.sort((a, b) => a.organizationId.localeCompare(b.organizationId));
  return {
    organizations,
    totals: {
      organizations: organizations.length,
      employees: employees.length,
      toMigrate: organizations.reduce((s, o) => s + o.toMigrate, 0),
      alreadySequential: organizations.reduce((s, o) => s + o.alreadySequential, 0),
    },
  };
}

/**
 * Applies the migration (idempotent; safe alongside concurrent employee creation).
 * The numbers actually used come from an atomic counter reservation made at apply
 * time, which equals the dry-run plan when nothing changed in between.
 */
export async function applyEmployeeIdMigration(db) {
  const employeesCol = db.collection('employees');
  const countersCol = db.collection('counters');
  const plan = await planEmployeeIdMigration(db);
  const applied = [];

  for (const org of plan.organizations) {
    if (org.toMigrate === 0) continue;
    const orgObjectId = new mongoose.Types.ObjectId(org.organizationId);
    const key = counterKey(org.organizationId);

    // Re-read legacy employees right before reserving (deterministic order)
    const legacy = (await employeesCol
      .find({ organization: orgObjectId }, { projection: { _id: 1, employeeId: 1, createdAt: 1 } })
      .toArray())
      .filter((e) => !isSequentialEmployeeId(e.employeeId))
      .sort(byCreation);
    if (legacy.length === 0) continue;

    // Never allocate below an existing sequential id
    const existingMax = (await employeesCol
      .find({ organization: orgObjectId }, { projection: { employeeId: 1 } })
      .toArray())
      .reduce((m, e) => Math.max(m, parseEmployeeSequence(e.employeeId) ?? 0), 0);
    await countersCol.updateOne({ _id: key }, { $max: { seq: existingMax }, $setOnInsert: { createdAt: new Date() } }, { upsert: true });

    // ONE atomic reservation for the whole block
    const reserved = await countersCol.findOneAndUpdate(
      { _id: key },
      { $inc: { seq: legacy.length }, $set: { updatedAt: new Date() } },
      { returnDocument: 'after' }
    );
    const first = reserved.seq - legacy.length + 1;

    for (const [i, e] of legacy.entries()) {
      const to = formatEmployeeId(first + i);
      // Conditional: only if still the legacy value (idempotent / race-safe)
      const res = await employeesCol.updateOne({ _id: e._id, employeeId: e.employeeId }, { $set: { employeeId: to } });
      applied.push({ organizationId: org.organizationId, _id: String(e._id), from: e.employeeId, to, updated: res.modifiedCount === 1 });
    }
  }
  return { applied, updated: applied.filter((a) => a.updated).length };
}
