// Groq AI integration tests. A fake fetch stands in for Groq to test every
// success/failure path deterministically and to capture exactly what would be sent.
// One live smoke test (synthetic data only) runs when a Groq key is configured.
import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createAiService, validateFeedback, AI_ADVISORY_NOTICE } from '../src/services/aiService.js';
import { config, resetTestDatabase, startTestServer, stopTestDatabase, signupAdmin, employeeInput, client } from './helpers.js';

const VALID = { summary: 'Performance has dipped below the improvement threshold over the last two appraisals.', strengths: ['Solid React skills'], improvementAreas: ['Consistency of delivery'], trainingRecommendations: ['Time-management workshop'] };
const reply = (status, body) => ({ ok: status >= 200 && status < 300, status, json: async () => body });

function fakeGroq(behaviour) {
  const calls = [];
  const fetchImpl = async (url, init) => {
    calls.push({ url, body: init.body ? JSON.parse(init.body) : null, auth: init.headers.Authorization });
    return behaviour(url, init);
  };
  return { calls, service: createAiService({ enabled: true, apiKey: 'gsk_test_fake_key', model: 'openai/gpt-oss-120b' }, { fetchImpl }) };
}

let srv;
let admin;
let employee;
before(async () => {
  srv = await startTestServer();
  await resetTestDatabase();
  admin = await signupAdmin(srv.url, { organization: 'AI Org' });
  employee = (await admin.c.post('/employees', employeeInput({ name: 'Secret Name', email: 'secret.person@example.test', role: 'Data Analyst', performanceScore: 64, location: 'Mumbai Office', manager: 'Boss Person', evaluationNotes: 'Private note about health' }))).body.employee;
});
after(async () => {
  await srv.close();
  await stopTestDatabase();
});

async function withService(service, fn) {
  const s = await startTestServer({ aiService: service });
  try { return await fn(s); } finally { await s.close(); }
}

describe('output validation', () => {
  test('accepts well-formed feedback and trims/limits it', () => {
    const v = validateFeedback(JSON.stringify({ ...VALID, strengths: ['  a  ', '', 'b', 'c', 'd', 'e'], extra: 'ignored' }));
    assert.deepEqual(v.strengths, ['a', 'b', 'c', 'd']);
    assert.ok(!('extra' in v));
  });
  test('rejects missing fields, wrong types and non-JSON', () => {
    for (const bad of ['not json', '[]', JSON.stringify({ ...VALID, summary: '' }), JSON.stringify({ ...VALID, strengths: 'x' }), JSON.stringify({ ...VALID, trainingRecommendations: [] })]) {
      assert.equal(validateFeedback(bad), null, bad);
    }
  });
});

describe('POST /api/ai/feedback', () => {
  test('returns validated advisory feedback; sends only anonymized data', async () => {
    const { calls, service } = fakeGroq(() => reply(200, { model: 'openai/gpt-oss-120b', choices: [{ message: { content: JSON.stringify(VALID) } }] }));
    await withService(service, async (s) => {
      const direct = client(s.url);
      direct.cookie = admin.c.cookie;
      const out = await direct.post('/ai/feedback', { employeeId: employee.id });
      assert.equal(out.status, 200, JSON.stringify(out.body));
      assert.deepEqual(out.body.feedback, VALID);
      assert.equal(out.body.advisory, AI_ADVISORY_NOTICE);
      const sent = JSON.stringify(calls.find((x) => x.url.endsWith('/chat/completions')).body.messages);
      for (const secret of ['Secret Name', 'secret.person@example.test', employee.id, 'Mumbai Office', 'Boss Person', 'Private note', 'Test Admin']) {
        assert.ok(!sent.includes(secret), `"${secret}" must not be sent to the AI provider`);
      }
      const payload = JSON.parse(calls.find((x) => x.url.endsWith('/chat/completions')).body.messages.find((m) => m.role === 'user').content);
      assert.deepEqual(Object.keys(payload).sort(), ['appraisalHistoryNewestFirst', 'currentScore', 'department', 'experienceYears', 'jobTitle', 'ratingThresholds', 'ratingTier', 'skills']);
      assert.equal(payload.jobTitle, 'Data Analyst');
      assert.equal(payload.currentScore, 64);
      assert.ok(payload.appraisalHistoryNewestFirst.every((h) => Object.keys(h).sort().join() === 'month,period,score'), 'history has no notes/evaluator/exact dates');
    });
  });

  test('invalid model output → 502, nothing fabricated', async () => {
    const { service } = fakeGroq(() => reply(200, { choices: [{ message: { content: '{"summary":"x"}' } }] }));
    await withService(service, async (s) => {
      const c = client(s.url);
      c.cookie = admin.c.cookie;
      const res = await c.post('/ai/feedback', { employeeId: employee.id });
      assert.equal(res.status, 502);
      assert.equal(res.body.error.code, 'AI_INVALID_OUTPUT');
      assert.ok(!('feedback' in res.body));
    });
  });

  test('provider failures map to clear errors (rejected key, rate limit, timeout, outage)', async () => {
    const scenarios = [
      [() => reply(401, {}), 503, 'AI_UNAVAILABLE'],
      [() => reply(429, {}), 429, 'AI_RATE_LIMITED'],
      [() => reply(500, {}), 503, 'AI_UNAVAILABLE'],
      [() => { const e = new Error('timeout'); e.name = 'TimeoutError'; throw e; }, 504, 'AI_TIMEOUT'],
      [() => { throw new Error('ECONNRESET'); }, 503, 'AI_UNAVAILABLE'],
    ];
    for (const [behaviour, status, code] of scenarios) {
      const { service } = fakeGroq(behaviour);
      await withService(service, async (s) => {
        const c = client(s.url);
        c.cookie = admin.c.cookie;
        const res = await c.post('/ai/feedback', { employeeId: employee.id });
        assert.equal(res.status, status, code);
        assert.equal(res.body.error.code, code);
        assert.ok(!JSON.stringify(res.body).includes('gsk_'), 'key never echoed');
      });
    }
  });

  test('no key configured → 503 with a clear "unavailable" message; status reports it', async () => {
    await withService(createAiService({ enabled: false, apiKey: '', model: 'openai/gpt-oss-120b' }), async (s) => {
      const c = client(s.url);
      c.cookie = admin.c.cookie;
      const status = await c.get('/ai/status');
      assert.deepEqual({ configured: status.body.configured, available: status.body.available }, { configured: false, available: false });
      const res = await c.post('/ai/feedback', { employeeId: employee.id });
      assert.equal(res.status, 503);
      assert.match(res.body.error.message, /unavailable/);
    });
  });

  test('another organization’s employee → 404; unauthenticated → 401', async () => {
    const { service, calls } = fakeGroq(() => reply(200, { choices: [{ message: { content: JSON.stringify(VALID) } }] }));
    await withService(service, async (s) => {
      const other = await signupAdmin(s.url, { organization: 'Other AI Org' });
      assert.equal((await other.c.post('/ai/feedback', { employeeId: employee.id })).status, 404);
      const anon = client(s.url);
      assert.equal((await anon.post('/ai/feedback', { employeeId: employee.id })).status, 401);
      assert.equal(calls.length, 0, 'provider never called');
    });
  });

  test('per-user AI rate limit (429)', async () => {
    const { service } = fakeGroq(() => reply(200, { choices: [{ message: { content: JSON.stringify(VALID) } }] }));
    const s = await startTestServer({ aiService: service, rateLimits: { login: { windowMs: 60000, limit: 100 }, register: { windowMs: 60000, limit: 100 }, ai: { windowMs: 60000, limit: 2 } } });
    try {
      const c = client(s.url);
      c.cookie = admin.c.cookie;
      const codes = [];
      for (let i = 0; i < 3; i += 1) codes.push((await c.post('/ai/feedback', { employeeId: employee.id })).status);
      assert.deepEqual(codes, [200, 200, 429]);
    } finally {
      await s.close();
    }
  });
});

describe('live Groq (synthetic data only)', { skip: !config.groq.enabled && 'no GROQ_API_KEY configured' }, () => {
  test('status reports the configured model as available and a real generation validates', async () => {
    const status = await admin.c.get('/ai/status');
    assert.equal(status.status, 200);
    assert.equal(status.body.available, true, status.body.message);
    const res = await admin.c.post('/ai/feedback', { employeeId: employee.id });
    assert.equal(res.status, 200, JSON.stringify(res.body));
    assert.ok(res.body.feedback.summary.length >= 20);
    assert.ok(res.body.feedback.trainingRecommendations.length >= 1);
    console.log(`    live Groq model=${res.body.model}; summary chars=${res.body.feedback.summary.length}; strengths=${res.body.feedback.strengths.length}; improvement=${res.body.feedback.improvementAreas.length}; training=${res.body.feedback.trainingRecommendations.length}`);
  });
});
