// Proxy trust + rate limiting for the real deployment topologies (simulated
// X-Forwarded-For chains). Uses the dedicated peoplepulse_test database.
//   Render only:        client → Render proxy (appends client IP) → Express   (hops = 1)
//   Vercel → Render:    client → Vercel (sets XFF = client IP, discards client value)
//                       → Render proxy (appends Vercel egress IP) → Express   (hops = 2)
import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { getConfig } from '../src/config/env.js';
import { resetTestDatabase, startTestServer, stopTestDatabase, client, uniq, signupAdmin } from './helpers.js';

before(async () => {
  const s = await startTestServer();
  await resetTestDatabase();
  await s.close();
});
after(async () => { await stopTestDatabase(); });

const failLogin = (c, email, xff) => c.post('/auth/login', { email, password: 'Wrong-pass-123' }, xff ? { 'X-Forwarded-For': xff } : {});

describe('TRUST_PROXY_HOPS configuration', () => {
  const base = { MONGODB_URI: 'mongodb+srv://u:p@h.example.net/', JWT_SECRET: 'x'.repeat(48) };
  test('defaults: 1 in production, 0 otherwise; explicit values validated', () => {
    assert.equal(getConfig({ ...base, NODE_ENV: 'production', CLIENT_URL: 'https://app.example.com' }).trustProxyHops, 1);
    assert.equal(getConfig({ ...base, NODE_ENV: 'development' }).trustProxyHops, 0);
    assert.equal(getConfig({ ...base, TRUST_PROXY_HOPS: '2' }).trustProxyHops, 2);
    for (const bad of ['-1', '6', '1.5', 'true', 'abc']) assert.throws(() => getConfig({ ...base, TRUST_PROXY_HOPS: bad }), /TRUST_PROXY_HOPS/, bad);
  });
});

describe('per-IP limit follows the trusted hop (no spoofing through the proxy)', () => {
  test('Render only (hops=1): a client cannot escape its IP bucket by faking X-Forwarded-For', async () => {
    const s = await startTestServer({ configOverrides: { trustProxyHops: 1 }, rateLimits: { login: { windowMs: 60_000, limit: 3 } } });
    try {
      const c = client(s.url);
      const statuses = [];
      // Render appends the REAL client IP (203.0.113.7) after whatever the client sent
      for (let i = 0; i < 5; i += 1) statuses.push((await failLogin(c, uniq('a'), `198.51.100.${i}, 203.0.113.7`)).status);
      assert.deepEqual(statuses, [401, 401, 401, 429, 429]);
      const other = await failLogin(c, uniq('b'), '203.0.113.99'); // a different real client
      assert.equal(other.status, 401, 'other clients keep their own bucket');
    } finally { await s.close(); }
  });

  test('Vercel → Render (hops=2): clients behind the shared Vercel egress IP get separate buckets', async () => {
    const s = await startTestServer({ configOverrides: { trustProxyHops: 2 }, rateLimits: { login: { windowMs: 60_000, limit: 3 } } });
    try {
      const c = client(s.url);
      const vercelEgress = '76.76.21.21';
      const attacker = [];
      for (let i = 0; i < 4; i += 1) attacker.push((await failLogin(c, uniq('x'), `192.0.2.10, ${vercelEgress}`)).status);
      assert.deepEqual(attacker, [401, 401, 401, 429]);
      const victim = await failLogin(c, uniq('y'), `192.0.2.20, ${vercelEgress}`);
      assert.equal(victim.status, 401, 'another user via the same Vercel egress is NOT locked out');
    } finally { await s.close(); }
  });
});

describe('protections that do not depend on the client IP', () => {
  test('per-account limit stops brute force even with a new (spoofed) IP on every attempt', async () => {
    const s = await startTestServer({ configOverrides: { trustProxyHops: 2 }, rateLimits: { loginAccount: { windowMs: 60_000, limit: 5 } } });
    try {
      const { account } = await signupAdmin(s.url);
      const c = client(s.url);
      const statuses = [];
      // Direct-to-API attacker controls the left-most XFF entries → a different "IP" each time
      for (let i = 0; i < 7; i += 1) statuses.push((await failLogin(c, account.email, `10.0.${i}.1, 198.51.100.${i}`)).status);
      assert.deepEqual(statuses, [401, 401, 401, 401, 401, 429, 429]);
      const ok = await client(s.url).post('/auth/login', { email: account.email, password: account.password }, { 'X-Forwarded-For': '10.9.9.9, 198.51.100.200' });
      assert.equal(ok.status, 429, 'the targeted account stays protected for the window (also blocks the attacker guessing right)');
      const otherAccount = await failLogin(c, uniq('other'), '10.0.99.1, 198.51.100.99');
      assert.equal(otherAccount.status, 401, 'other accounts unaffected');
    } finally { await s.close(); }
  });

  test('successful logins do not count toward the per-account limit', async () => {
    const s = await startTestServer({ rateLimits: { loginAccount: { windowMs: 60_000, limit: 2 } } });
    try {
      const { account } = await signupAdmin(s.url);
      for (let i = 0; i < 4; i += 1) assert.equal((await client(s.url).post('/auth/login', { email: account.email, password: account.password })).status, 200);
    } finally { await s.close(); }
  });

  test('global sign-up cap applies across all client IPs', async () => {
    const s = await startTestServer({ configOverrides: { trustProxyHops: 2 }, rateLimits: { registerGlobal: { windowMs: 60_000, limit: 3 } } });
    try {
      const statuses = [];
      for (let i = 0; i < 5; i += 1) {
        const res = await client(s.url).post('/auth/register', { name: 'N', email: uniq('g'), organization: 'O', password: 'Str0ng-pass-123' }, { 'X-Forwarded-For': `10.1.${i}.1, 198.51.100.${i}` });
        statuses.push(res.status);
      }
      assert.deepEqual(statuses, [201, 201, 201, 429, 429]);
    } finally { await s.close(); }
  });
});
