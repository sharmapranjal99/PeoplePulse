// Authentication, session, CSRF, injection and rate-limit tests (real MongoDB test DB).
import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { Organization } from '../src/models/Organization.js';
import { User } from '../src/models/User.js';
import { signSessionToken } from '../src/services/tokenService.js';
import { config, resetTestDatabase, startTestServer, stopTestDatabase, client, uniq, signupAdmin, CLIENT } from './helpers.js';

let srv;
before(async () => {
  srv = await startTestServer();
  await resetTestDatabase();
});
after(async () => {
  await srv.close();
  await stopTestDatabase();
});

describe('signup', () => {
  test('creates an isolated organization + admin, sets an HttpOnly session cookie, never returns secrets', async () => {
    const c = client(srv.url);
    const email = uniq('Signup.Admin').toUpperCase();
    const res = await c.post('/auth/register', { name: '  Jane Admin ', email, organization: ' Acme HR ', password: 'Str0ng-pass-123', confirmPassword: 'Str0ng-pass-123', role: 'Superuser', orgId: 'attacker-org' });
    assert.equal(res.status, 201);
    assert.deepEqual(Object.keys(res.body.user).sort(), ['email', 'id', 'name', 'orgId', 'organization', 'role']);
    assert.equal(res.body.user.email, email.toLowerCase());
    assert.equal(res.body.user.name, 'Jane Admin');
    assert.equal(res.body.user.organization, 'Acme HR');
    assert.equal(res.body.user.role, 'HR Administrator', 'role is set by the server, not the client');
    assert.notEqual(res.body.user.orgId, 'attacker-org', 'client orgId is ignored');
    assert.ok(await Organization.exists({ _id: res.body.user.orgId }));
    const cookie = res.setCookies.find((s) => s.startsWith('pp_session='));
    assert.match(cookie, /HttpOnly/i);
    assert.match(cookie, /SameSite=Lax/i);
    assert.match(cookie, /Path=\/api/);
    assert.ok(!JSON.stringify(res.body).includes('passwordHash'));
    const stored = await User.findOne({ email: email.toLowerCase() }).select('+passwordHash').lean();
    assert.match(stored.passwordHash, /^\$2[aby]\$12\$/, 'bcrypt hash with cost 12');
    assert.ok(!stored.passwordHash.includes('Str0ng'));
  });

  test('every signup gets its own organization, even with the same organization name', async () => {
    const a = await signupAdmin(srv.url, { organization: 'Same Name Ltd' });
    const b = await signupAdmin(srv.url, { organization: 'Same Name Ltd' });
    assert.notEqual(a.user.orgId, b.user.orgId);
  });

  test('duplicate email is rejected (case-insensitive) and creates nothing', async () => {
    const { account } = await signupAdmin(srv.url);
    const orgsBefore = await Organization.countDocuments();
    const res = await client(srv.url).post('/auth/register', { ...account, email: account.email.toUpperCase(), organization: 'Another Org', confirmPassword: account.password });
    assert.equal(res.status, 409);
    assert.match(res.body.error.message, /already exists/);
    assert.equal(await Organization.countDocuments(), orgsBefore, 'no orphan organization');
  });

  test('server-side validation rejects invalid input', async () => {
    const good = { name: 'X', email: uniq('v'), organization: 'Org', password: 'Str0ng-pass-123' };
    const cases = [
      [{ ...good, name: '' }, /Full Name is required/],
      [{ ...good, email: 'not-an-email' }, /valid/],
      [{ ...good, organization: '   ' }, /Organization Name is required/],
      [{ ...good, password: 'short' }, /at least 8/],
      [{ ...good, password: 'x'.repeat(73) }, /too long/],
      [{ ...good, confirmPassword: 'different-123' }, /do not match/],
      [{ ...good, name: { first: 'x' } }, /must be text/],
      [{ ...good, name: 'n'.repeat(101) }, /at most 100/],
    ];
    for (const [body, message] of cases) {
      const res = await client(srv.url).post('/auth/register', body);
      assert.equal(res.status, 400, JSON.stringify(body));
      assert.match(res.body.error.message, message);
    }
  });
});

describe('login, session restoration, logout', () => {
  test('wrong password and unknown email give the same generic error', async () => {
    const { account } = await signupAdmin(srv.url);
    const wrong = await client(srv.url).post('/auth/login', { email: account.email, password: 'Wrong-pass-123' });
    const unknown = await client(srv.url).post('/auth/login', { email: uniq('nobody'), password: 'Wrong-pass-123' });
    assert.equal(wrong.status, 401);
    assert.equal(unknown.status, 401);
    assert.equal(wrong.body.error.message, unknown.body.error.message);
    assert.equal((await client(srv.url).post('/auth/login', { email: account.email })).status, 400);
  });

  test('login → /me restores the session → logout revokes the token', async () => {
    const { account } = await signupAdmin(srv.url);
    const c = client(srv.url);
    assert.equal((await c.get('/auth/me')).status, 401);
    const login = await c.post('/auth/login', { email: `  ${account.email.toUpperCase()} `, password: account.password });
    assert.equal(login.status, 200);
    const me = await c.get('/auth/me');
    assert.equal(me.status, 200);
    assert.equal(me.body.user.email, account.email);
    const stolen = c.cookie;
    const out = await c.post('/auth/logout');
    assert.equal(out.status, 200);
    assert.ok(out.setCookies.some((s) => s.startsWith('pp_session=;')), 'cookie cleared');
    assert.equal((await c.get('/auth/me')).status, 401);
    const replay = client(srv.url);
    replay.cookie = stolen;
    assert.equal((await replay.get('/auth/me')).status, 401, 'a token captured before logout is rejected');
  });

  test('forged, tampered and foreign-secret tokens are rejected', async () => {
    const { user } = await signupAdmin(srv.url);
    const doc = await User.findById(user.id);
    const forged = client(srv.url);
    forged.cookie = `pp_session=${signSessionToken(doc, 'a-completely-different-secret-value-123456')}`;
    assert.equal((await forged.get('/auth/me')).status, 401);
    const tampered = client(srv.url);
    tampered.cookie = `pp_session=${signSessionToken(doc, config.jwtSecret).slice(0, -3)}abc`;
    assert.equal((await tampered.get('/auth/me')).status, 401);
    const garbage = client(srv.url);
    garbage.cookie = 'pp_session=not-a-jwt';
    assert.equal((await garbage.get('/auth/me')).status, 401);
  });

  test('protected routes require a session', async () => {
    const anon = client(srv.url);
    for (const path of ['/employees', '/settings', '/activities', '/notifications/read-state', '/ai/status']) {
      assert.equal((await anon.get(path)).status, 401, path);
    }
    assert.equal((await anon.post('/employees', {})).status, 401);
  });
});

describe('request security', () => {
  test('CSRF: missing custom header or foreign origin is blocked; allowed origin passes', async () => {
    const noHeader = client(srv.url, { csrfHeader: false });
    assert.equal((await noHeader.post('/auth/login', { email: 'a@b.co', password: 'x' })).status, 403);
    const evil = client(srv.url, { origin: 'https://evil.example' });
    assert.equal((await evil.post('/auth/login', { email: 'a@b.co', password: 'x' })).status, 403);
    const ok = client(srv.url, { origin: CLIENT });
    assert.equal((await ok.post('/auth/login', { email: 'a@b.co', password: 'Whatever-123' })).status, 401);
  });

  test('CORS only allows the configured client origin with credentials', async () => {
    const allowed = await fetch(`${srv.url}/health`, { headers: { Origin: CLIENT } });
    assert.equal(allowed.headers.get('access-control-allow-origin'), CLIENT);
    assert.equal(allowed.headers.get('access-control-allow-credentials'), 'true');
    const foreign = await fetch(`${srv.url}/health`, { headers: { Origin: 'https://evil.example' } });
    assert.equal(foreign.headers.get('access-control-allow-origin'), null);
  });

  test('NoSQL operator injection is rejected', async () => {
    const { account } = await signupAdmin(srv.url);
    const c = client(srv.url);
    assert.equal((await c.post('/auth/login', { email: { $ne: null }, password: { $ne: null } })).status, 400);
    assert.equal((await c.post('/auth/login', { email: account.email, password: { $gt: '' } })).status, 400);
    assert.equal((await c.post('/auth/login', { 'email.$': 'x', password: 'y' })).status, 400);
    assert.equal((await c.get('/employees?department[$ne]=x')).status, 401, 'unauthenticated first');
  });

  test('malformed JSON and oversized bodies get safe errors', async () => {
    const c = client(srv.url);
    const bad = await c.request('POST', '/auth/login', '{"email":', {});
    assert.equal(bad.status, 400);
    assert.equal(bad.body.error.code, 'INVALID_JSON');
    const big = await c.post('/auth/register', { name: 'x', email: uniq('big'), organization: 'o', password: 'p'.repeat(200 * 1024) });
    assert.equal(big.status, 413);
    assert.ok(!JSON.stringify(big.body).match(/stack|at .*\.js/), 'no stack traces');
  });

  test('health endpoints expose no internals', async () => {
    const live = await client(srv.url).get('/health');
    const ready = await client(srv.url).get('/health/ready');
    assert.deepEqual(live.body, { status: 'ok' });
    assert.deepEqual(ready.body, { status: 'ready', database: 'connected' });
  });
});

describe('rate limiting', () => {
  test('repeated failed logins are throttled (429)', async () => {
    const limited = await startTestServer({ rateLimits: { login: { windowMs: 60_000, limit: 3 }, register: { windowMs: 60_000, limit: 3 }, ai: { windowMs: 60_000, limit: 3 } } });
    try {
      const c = client(limited.url);
      const statuses = [];
      for (let i = 0; i < 5; i += 1) statuses.push((await c.post('/auth/login', { email: uniq('rl'), password: 'Wrong-pass-123' })).status);
      assert.deepEqual(statuses, [401, 401, 401, 429, 429]);
      const res = await c.post('/auth/login', { email: uniq('rl'), password: 'Wrong-pass-123' });
      assert.match(res.body.error.message, /Too many failed login attempts/);
    } finally {
      await limited.close();
    }
  });
});
