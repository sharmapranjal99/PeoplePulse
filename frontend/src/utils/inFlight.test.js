// Regression tests for the duplicate-submission bug (double-clicking Save created
// two appraisals). Run with: npm test
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { createInFlightGuard } from './inFlight.js';

const deferred = () => {
  let resolve;
  let reject;
  const promise = new Promise((res, rej) => { resolve = res; reject = rej; });
  return { promise, resolve, reject };
};

describe('createInFlightGuard', () => {
  test('a second call while the first is pending is rejected (double-click)', async () => {
    const guard = createInFlightGuard();
    const d = deferred();
    let calls = 0;
    const task = () => { calls += 1; return d.promise; };
    const first = guard.run(task);
    const second = await guard.run(task); // same tick as a double-click
    assert.deepEqual(second, { started: false });
    assert.equal(guard.isPending(), true);
    d.resolve('saved');
    assert.deepEqual(await first, { started: true, value: 'saved' });
    assert.equal(calls, 1, 'the request is sent exactly once');
    assert.equal(guard.isPending(), false);
  });

  test('many rapid calls → exactly one task runs', async () => {
    const guard = createInFlightGuard();
    const d = deferred();
    let calls = 0;
    const results = [1, 2, 3, 4, 5].map(() => guard.run(() => { calls += 1; return d.promise; }));
    d.resolve('ok');
    const settled = await Promise.all(results);
    assert.equal(calls, 1);
    assert.equal(settled.filter((r) => r.started).length, 1);
  });

  test('released after success, so a later save works', async () => {
    const guard = createInFlightGuard();
    await guard.run(async () => 'a');
    assert.deepEqual(await guard.run(async () => 'b'), { started: true, value: 'b' });
  });

  test('errors propagate and release the guard (retry works)', async () => {
    const guard = createInFlightGuard();
    await assert.rejects(guard.run(async () => { throw new Error('network down'); }), /network down/);
    assert.equal(guard.isPending(), false);
    await assert.rejects(guard.run(() => { throw new Error('sync failure'); }), /sync failure/);
    assert.equal(guard.isPending(), false);
    assert.deepEqual(await guard.run(async () => 'retried'), { started: true, value: 'retried' });
  });

  test('separate guards are independent', async () => {
    const a = createInFlightGuard();
    const b = createInFlightGuard();
    const d = deferred();
    const pendingA = a.run(() => d.promise);
    assert.deepEqual(await b.run(async () => 'b ran'), { started: true, value: 'b ran' });
    d.resolve('a done');
    assert.equal((await pendingA).value, 'a done');
  });
});
