// Focused tests for H2: collision-safe employee / evaluation IDs and
// compatibility with records already stored by earlier versions.
import { test, describe, mock } from 'node:test';
import assert from 'node:assert/strict';
import { createEmployeeId, createEvaluationId, ensureUniqueIds } from './ids.js';
import {
  addEvaluationToEmployee,
  createEvaluation,
  sortEvaluationsNewestFirst,
  withDerivedScore,
} from './evaluations.js';

// Makes crypto.getRandomValues fill each call with the next byte value in `sequence`
const withFixedRandom = (sequence, fn) => {
  let call = 0;
  const spy = mock.method(globalThis.crypto, 'getRandomValues', (arr) => {
    arr.fill(sequence[Math.min(call, sequence.length - 1)]);
    call += 1;
    return arr;
  });
  try {
    return fn();
  } finally {
    spy.mock.restore();
  }
};

describe('employee IDs', () => {
  test('format is EMP- plus 8 uppercase hex characters', () => {
    assert.match(createEmployeeId(), /^EMP-[0-9A-F]{8}$/);
  });

  test('10,000 generated IDs are all unique', () => {
    const taken = new Set();
    for (let i = 0; i < 10_000; i += 1) taken.add(createEmployeeId(taken));
    assert.equal(taken.size, 10_000);
  });

  test('regenerates when the candidate is already used in the organization', () => {
    const id = withFixedRandom([0xaa, 0xbb], () => createEmployeeId(['EMP-AAAAAAAA', 'EMP-1234']));
    assert.equal(id, 'EMP-BBBBBBBB');
  });

  test('throws a clear error instead of returning a duplicate if it can never find a free ID', () => {
    assert.throws(
      () => withFixedRandom([0xaa], () => createEmployeeId(['EMP-AAAAAAAA'])),
      /Unable to generate a unique employee ID/
    );
  });
});

describe('evaluation IDs', () => {
  test('format keeps the eval_<ms> prefix and adds 32 hex characters', () => {
    const now = new Date('2026-11-15T10:00:00.000Z');
    assert.match(createEvaluationId(now), new RegExp(`^eval_${now.getTime()}_[0-9a-f]{32}$`));
  });

  test('10,000 IDs created in the SAME millisecond are all unique', () => {
    const now = new Date('2026-11-15T10:00:00.000Z');
    const ids = new Set(Array.from({ length: 10_000 }, () => createEvaluationId(now)));
    assert.equal(ids.size, 10_000);
  });

  test('two appraisals created in the same millisecond get different IDs', () => {
    const now = new Date('2026-11-15T10:00:00.000Z');
    const opts = { today: '2026-11-15', now };
    const a = createEvaluation({ score: 70, date: '2026-11-01' }, opts);
    const b = createEvaluation({ score: 80, date: '2026-11-01' }, opts);
    assert.notEqual(a.id, b.id);
  });

  test('addEvaluationToEmployee re-issues an ID that already exists in the history', () => {
    const existing = { id: 'eval_1000', score: 60, date: '2026-01-01' };
    const clash = { id: 'eval_1000', score: 75, date: '2026-02-01', recordedAt: '2026-02-01T00:00:00.000Z' };
    const emp = addEvaluationToEmployee({ id: 'EMP-1', evaluations: [existing] }, clash, '2026-11-15');
    assert.equal(emp.evaluations.length, 2);
    assert.equal(new Set(emp.evaluations.map((e) => e.id)).size, 2);
    assert.ok(emp.evaluations.some((e) => e.id === 'eval_1000' && e.score === 60));
    assert.equal(emp.performanceScore, 75);
  });

  test('legacy timestamp tie-breaking still works with the new ID format', () => {
    const sorted = sortEvaluationsNewestFirst([
      { id: 'eval_1000_ffffffffffffffffffffffffffffffff', score: 60, date: '2026-05-01' },
      { id: 'eval_2000_00000000000000000000000000000000', score: 75, date: '2026-05-01' },
      { id: 'eval_1500', score: 70, date: '2026-05-01' }, // legacy format
    ]);
    assert.deepEqual(sorted.map((e) => e.score), [75, 70, 60]);
  });
});

describe('compatibility with existing stored records', () => {
  const legacyEmployees = () => [
    {
      id: 'EMP-4821',
      name: 'Legacy One',
      evaluations: [
        { id: 'eval_1731000000000', score: 80, date: '2026-06-30' },
        { id: 'eval_1730000000000', score: 70, date: '2026-03-31' },
      ],
    },
    { id: 'EMP-1093', name: 'Legacy Two', evaluations: [{ id: 'eval_1731500000000', score: 65, date: '2026-07-01' }] },
  ];

  test('unique legacy IDs (EMP-1234 / eval_<ms>) are left completely unchanged', () => {
    const input = legacyEmployees();
    const output = ensureUniqueIds(input);
    assert.equal(output, input); // same array reference: nothing rewritten
    assert.deepEqual(output, legacyEmployees());
  });

  test('duplicate employee IDs: first record keeps its ID, later duplicates get a new unique one', () => {
    const input = [
      { id: 'EMP-4821', name: 'First' },
      { id: 'EMP-1093', name: 'Other' },
      { id: 'EMP-4821', name: 'Collided' },
    ];
    const output = ensureUniqueIds(input);
    assert.equal(output[0].id, 'EMP-4821');
    assert.equal(output[1].id, 'EMP-1093');
    assert.match(output[2].id, /^EMP-[0-9A-F]{8}$/);
    assert.equal(new Set(output.map((e) => e.id)).size, 3);
    assert.equal(output[2].name, 'Collided'); // data preserved
    assert.equal(input[2].id, 'EMP-4821'); // input not mutated
  });

  test('records with a missing ID receive one', () => {
    const output = ensureUniqueIds([{ name: 'No ID' }, { id: '', name: 'Empty ID' }]);
    assert.ok(output.every((e) => /^EMP-[0-9A-F]{8}$/.test(e.id)));
    assert.notEqual(output[0].id, output[1].id);
  });

  test('duplicate evaluation IDs within one history: first kept, duplicate re-issued, history preserved', () => {
    const output = ensureUniqueIds([
      {
        id: 'EMP-4821',
        evaluations: [
          { id: 'eval_1731000000000', score: 80, date: '2026-06-30' },
          { id: 'eval_1731000000000', score: 70, date: '2026-03-31' },
        ],
      },
    ]);
    const [first, second] = output[0].evaluations;
    assert.equal(output[0].id, 'EMP-4821');
    assert.equal(first.id, 'eval_1731000000000');
    assert.match(second.id, /^eval_\d+_[0-9a-f]{32}$/);
    assert.deepEqual(output[0].evaluations.map((e) => e.score), [80, 70]);
  });

  test('repaired legacy records still derive the correct current score (H1 behaviour intact)', () => {
    const [emp] = ensureUniqueIds([
      {
        id: 'EMP-4821',
        evaluations: [
          { id: 'eval_1', score: 50, date: '2026-01-15' },
          { id: 'eval_1', score: 77, date: '2026-08-15' },
        ],
      },
    ]).map((e) => withDerivedScore(e, '2026-11-15'));
    assert.equal(emp.performanceScore, 77);
    assert.equal(emp.evaluations.length, 2);
  });

  test('a new employee ID never collides with legacy IDs in the organization', () => {
    const existing = legacyEmployees().map((e) => e.id);
    const id = withFixedRandom([0x12, 0x34], () => createEmployeeId([...existing, 'EMP-12121212']));
    assert.equal(id, 'EMP-34343434');
  });
});
