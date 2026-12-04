// Integration-test harness: real Express app + real MongoDB Atlas, but ONLY the
// dedicated, disposable test database. Hard guards protect every other database.
import mongoose from 'mongoose';
import { loadEnvFile, getConfig } from '../src/config/env.js';
import { connectDatabase, disconnectDatabase } from '../src/config/db.js';
import { createApp } from '../src/app.js';

export const TEST_DB = 'peoplepulse_test';
const MARKER_COLLECTION = '__peoplepulse_test_marker';
export const CLIENT = 'http://localhost:5173';

loadEnvFile();
const base = getConfig({ ...process.env, NODE_ENV: 'test' });
if (!TEST_DB.endsWith('_test') || TEST_DB === base.dbName) throw new Error('Refusing to run: test database must be a dedicated *_test database.');
export const config = Object.freeze({ ...base, dbName: TEST_DB, groq: Object.freeze({ ...base.groq }) });

const GENEROUS = {
  loginAccount: { windowMs: 60_000, limit: 10_000 },
  login: { windowMs: 60_000, limit: 10_000 },
  registerGlobal: { windowMs: 60_000, limit: 10_000 },
  register: { windowMs: 60_000, limit: 10_000 },
  ai: { windowMs: 60_000, limit: 10_000 },
};

// Refuses to touch the test database unless it is empty or was created by us.
async function assertDisposable(db) {
  const cols = (await db.listCollections({}, { nameOnly: true }).toArray()).map((c) => c.name);
  if (cols.length === 0 || cols.includes(MARKER_COLLECTION)) return;
  let docs = 0;
  for (const c of cols) docs += await db.collection(c).estimatedDocumentCount();
  if (docs > 0) throw new Error(`Refusing to run: ${TEST_DB} contains ${docs} documents not created by the PeoplePulse test suite.`);
}

export async function resetTestDatabase() {
  const db = mongoose.connection.db;
  if (db.databaseName !== TEST_DB) throw new Error(`Refusing to reset database "${db.databaseName}".`);
  await assertDisposable(db);
  await db.dropDatabase();
  await db.collection(MARKER_COLLECTION).insertOne({ createdBy: 'peoplepulse-test-suite', at: new Date() });
  await Promise.all(Object.values(mongoose.models).map((m) => m.syncIndexes()));
}

export async function startTestServer({ rateLimits = GENEROUS, aiService, configOverrides = {} } = {}) {
  if (mongoose.connection.readyState !== 1) await connectDatabase(config);
  if (mongoose.connection.db.databaseName !== TEST_DB) throw new Error('Connected to the wrong database.');
  const app = createApp({ ...config, ...configOverrides }, { rateLimits: { ...GENEROUS, ...rateLimits }, ...(aiService ? { aiService } : {}) });
  const server = app.listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  const url = `http://127.0.0.1:${server.address().port}/api`;
  return { url, close: () => new Promise((resolve) => server.close(resolve)) };
}

export async function stopTestDatabase({ drop = true } = {}) {
  if (mongoose.connection.readyState === 1 && drop) {
    const db = mongoose.connection.db;
    if (db.databaseName === TEST_DB) await db.dropDatabase();
  }
  await disconnectDatabase();
}

// Minimal browser-like client with a cookie jar and the CSRF header
export function client(url, { origin = CLIENT, csrfHeader = true } = {}) {
  let cookie = '';
  const request = async (method, path, body, extraHeaders = {}) => {
    const headers = { Origin: origin, ...extraHeaders };
    if (csrfHeader) headers['X-Requested-With'] = 'XMLHttpRequest';
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    if (cookie) headers.Cookie = cookie;
    const res = await fetch(url + path, { method, headers, body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body) });
    const setCookies = res.headers.getSetCookie();
    for (const sc of setCookies) {
      const [pair] = sc.split(';');
      if (pair.startsWith('pp_session=')) cookie = pair.endsWith('=') ? '' : pair;
    }
    let json = null;
    try { json = await res.json(); } catch { /* empty body */ }
    return { status: res.status, body: json, setCookies, headers: res.headers };
  };
  return {
    request,
    get: (p, h) => request('GET', p, undefined, h),
    post: (p, b, h) => request('POST', p, b ?? {}, h),
    put: (p, b, h) => request('PUT', p, b ?? {}, h),
    del: (p, h) => request('DELETE', p, undefined, h),
    get cookie() { return cookie; },
    set cookie(v) { cookie = v; },
  };
}

let seq = 0;
export const uniq = (prefix) => `${prefix}.${Date.now().toString(36)}.${(seq += 1)}@example.test`;

export async function signupAdmin(url, overrides = {}) {
  const c = client(url);
  const account = { name: 'Test Admin', email: uniq('admin'), organization: `Test Org ${seq}`, password: 'Str0ng-pass-123', ...overrides };
  const res = await c.post('/auth/register', { ...account, confirmPassword: account.password });
  if (res.status !== 201) throw new Error(`signup failed: ${res.status} ${JSON.stringify(res.body)}`);
  return { c, account, user: res.body.user };
}

export const todayISO = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

export const employeeInput = (overrides = {}) => ({
  name: 'Alex Example',
  email: uniq('emp'),
  department: 'Engineering',
  role: 'Engineer',
  experience: 3,
  skills: 'React, SQL',
  performanceScore: 82,
  evaluationPeriod: 'Quarterly',
  evaluationDate: todayISO(),
  status: 'Active',
  ...overrides,
});
