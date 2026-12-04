// Admin password reset (scripts/reset-admin-password.js) - dedicated test database only.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { resetTestDatabase, startTestServer, stopTestDatabase, client, signupAdmin } from './helpers.js';
import { resetAdminPassword } from '../src/services/passwordReset.js';

let s;
before(async () => { s = await startTestServer(); await resetTestDatabase(); });
after(async () => { await s.close(); await stopTestDatabase(); });

test('new password works, old password fails, and every existing session is signed out', async () => {
  const { account, c: session } = await signupAdmin(s.url);
  const other = client(s.url);
  assert.equal((await other.post('/auth/login', { email: account.email, password: account.password })).status, 200);
  assert.equal((await session.get('/auth/me')).status, 200);

  await resetAdminPassword(account.email.toUpperCase(), 'Brand-new-pass-456');

  assert.equal((await session.get('/auth/me')).status, 401, 'session 1 revoked');
  assert.equal((await other.get('/auth/me')).status, 401, 'session 2 revoked');
  assert.equal((await client(s.url).post('/auth/login', { email: account.email, password: account.password })).status, 401);
  assert.equal((await client(s.url).post('/auth/login', { email: account.email, password: 'Brand-new-pass-456' })).status, 200);
});

test('rejects weak passwords and unknown accounts without changing anything', async () => {
  const { account, c: session } = await signupAdmin(s.url);
  await assert.rejects(resetAdminPassword(account.email, 'short'), /at least 8/);
  await assert.rejects(resetAdminPassword('nobody@example.test', 'Long-enough-pass-1'), /No PeoplePulse account/);
  assert.equal((await session.get('/auth/me')).status, 200, 'session untouched');
  assert.equal((await client(s.url).post('/auth/login', { email: account.email, password: account.password })).status, 200);
});
