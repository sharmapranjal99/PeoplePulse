// Migrates legacy random employee ids (EMP-3F9A1C2B) to sequential ids (EMP-0001…)
// in the PeoplePulse APPLICATION database only.
//
//   node scripts/migrate-employee-ids.js            → dry run + backup (no changes)
//   node scripts/migrate-employee-ids.js --apply    → backup, then migrate
//
// Safety:
// - Refuses to touch any database other than the configured PeoplePulse database
//   (never "test", "admin", "local" or another project's database).
// - Writes a full backup of employees + counters BEFORE any change, outside the
//   repository, and verifies it can be read back.
// - Only the employeeId field changes; idempotent (re-running changes nothing).
// - Prints NO names, emails or credentials (only ids, counts and timestamps).
import { createHash } from 'node:crypto';
import dns from 'node:dns';
import { mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import mongoose from 'mongoose';
const { EJSON } = mongoose.mongo.BSON;
import { loadEnvFile, getConfig } from '../src/config/env.js';
import { planEmployeeIdMigration, applyEmployeeIdMigration } from '../src/services/employeeIdService.js';

const APPLY = process.argv.includes('--apply');
const BACKUP_DIR = process.env.PEOPLEPULSE_BACKUP_DIR || join(homedir(), 'PeoplePulse-backups');
const FORBIDDEN_DBS = ['test', 'admin', 'local', 'config'];

loadEnvFile();
const config = getConfig();
if (FORBIDDEN_DBS.includes(config.dbName) || !config.dbName.startsWith('peoplepulse')) {
  console.error(`Refusing to run against database "${config.dbName}".`);
  process.exit(1);
}
if (config.dnsServers.length) dns.setServers(config.dnsServers);

const conn = await mongoose.createConnection(config.mongoUri, { dbName: config.dbName, serverSelectionTimeoutMS: 15000 }).asPromise();
const db = conn.db;
if (db.databaseName !== config.dbName) throw new Error('Connected to an unexpected database.');

try {
  // ---------- backup (always, before anything else) ----------
  mkdirSync(BACKUP_DIR, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const employees = await db.collection('employees').find({}).toArray();
  const counters = await db.collection('counters').find({}).toArray();
  const backup = { database: db.databaseName, createdAt: new Date().toISOString(), employees, counters };
  // Canonical Extended JSON keeps ObjectId/Date types exactly (restorable with mongoimport/EJSON)
  const json = EJSON.stringify(backup, { relaxed: false }, 2);
  const file = join(BACKUP_DIR, `employees-before-sequential-ids-${stamp}.json`);
  writeFileSync(file, json, { mode: 0o600 });
  const readBack = EJSON.parse(readFileSync(file, 'utf8'), { relaxed: false });
  const sha256 = createHash('sha256').update(readFileSync(file)).digest('hex');
  const backupOk = readBack.employees.length === employees.length && readBack.counters.length === counters.length
    && readBack.employees.every((e, i) => String(e._id) === String(employees[i]._id) && e.employeeId === employees[i].employeeId);
  console.log(`Backup: ${file}`);
  console.log(`  employees=${readBack.employees.length}, counters=${readBack.counters.length}, sha256=${sha256.slice(0, 16)}…, read-back verified=${backupOk}`);
  if (!backupOk) throw new Error('Backup verification failed - nothing was changed.');

  // ---------- dry-run report ----------
  const plan = await planEmployeeIdMigration(db);
  console.log(`\nDatabase "${db.databaseName}": organizations=${plan.totals.organizations}, employees=${plan.totals.employees}, already sequential=${plan.totals.alreadySequential}, to migrate=${plan.totals.toMigrate}`);
  for (const org of plan.organizations) {
    console.log(`\nOrganization …${org.organizationId.slice(-6)}: employees=${org.employees}, to migrate=${org.toMigrate}, counter ${org.counterBefore} → ${org.counterAfter}`);
    for (const c of org.changes) console.log(`  ${c.from.padEnd(13)} → ${c.to.padEnd(9)} (created ${c.createdAt}, _id …${c._id.slice(-6)})`);
  }
  const reportFile = join(BACKUP_DIR, `employee-id-migration-plan-${stamp}.json`);
  writeFileSync(reportFile, JSON.stringify(plan, null, 2), { mode: 0o600 });
  console.log(`\nDry-run report: ${reportFile}`);

  if (!APPLY) {
    console.log('\nDRY RUN ONLY - no records were changed. Re-run with --apply to migrate.');
  } else {
    const result = await applyEmployeeIdMigration(db);
    console.log(`\nAPPLIED: ${result.updated} employee id(s) updated.`);
    for (const a of result.applied) console.log(`  ${a.from.padEnd(13)} → ${a.to.padEnd(9)} updated=${a.updated}`);
    const after = await planEmployeeIdMigration(db);
    console.log(`Verification: remaining to migrate=${after.totals.toMigrate}, total employees=${after.totals.employees}`);
  }
} finally {
  await conn.close();
}
