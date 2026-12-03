// Focused tests for Batch B (M-2): admin profile validation. Synthetic data only.
// Run with: npm test   (uses Node's built-in test runner, no extra dependencies)
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { validateProfileUpdate, isSameAccount } from './profile.js';

const USER = { id: 'usr_1', name: 'Admin One', email: 'admin.one@example.test', organization: 'Org One', orgId: 'org_one_ab12', role: 'HR Administrator' };
const OTHER = { id: 'usr_2', name: 'Admin Two', email: 'admin.two@example.test', organization: 'Org Two', orgId: 'org_two_cd34' };
const ACCOUNTS = [USER, OTHER];
const valid = { name: 'Admin One', email: 'admin.one@example.test', organization: 'Org One' };

describe('validateProfileUpdate – required fields and format', () => {
  const cases = [
    [{ ...valid, name: '' }, /Admin Full Name is required/],
    [{ ...valid, name: '   ' }, /Admin Full Name is required/],
    [{ ...valid, email: '' }, /Registered Work Email is required/],
    [{ ...valid, email: '   ' }, /Registered Work Email is required/],
    [{ ...valid, email: 'not-an-email' }, /valid work email/],
    [{ ...valid, email: 'a b@example.test' }, /valid work email/],
    [{ ...valid, email: 'a@b' }, /valid work email/],
    [{ ...valid, email: 'a@@example.test' }, /valid work email/],
    [{ ...valid, organization: '' }, /Organization Name is required/],
    [{ ...valid, organization: '  ' }, /Organization Name is required/],
    [{ name: undefined, email: undefined, organization: undefined }, /Admin Full Name is required/],
  ];
  for (const [fields, message] of cases) {
    test(`rejects ${JSON.stringify(fields)}`, () => {
      assert.throws(() => validateProfileUpdate(USER, fields, ACCOUNTS), message);
    });
  }

  test('rejects when nobody is signed in', () => {
    assert.throws(() => validateProfileUpdate(null, valid, ACCOUNTS), /signed in/);
  });
});

describe('validateProfileUpdate – duplicate emails', () => {
  test("rejects another account's email, ignoring case and whitespace", () => {
    assert.throws(() => validateProfileUpdate(USER, { ...valid, email: 'admin.two@example.test' }, ACCOUNTS), /already uses this email/);
    assert.throws(() => validateProfileUpdate(USER, { ...valid, email: '  ADMIN.Two@Example.TEST ' }, ACCOUNTS), /already uses this email/);
  });

  test("allows keeping your own email (any case)", () => {
    const { updates, changedFields } = validateProfileUpdate(USER, { ...valid, email: 'ADMIN.ONE@example.test' }, ACCOUNTS);
    assert.equal(updates.email, 'admin.one@example.test');
    assert.deepEqual(changedFields, []);
  });

  test('legacy data without ids: own account recognised by email', () => {
    const legacyUser = { ...USER, id: undefined };
    const legacyAccounts = [{ ...USER, id: undefined }, { ...OTHER, id: undefined }];
    assert.doesNotThrow(() => validateProfileUpdate(legacyUser, { ...valid, name: 'Renamed' }, legacyAccounts));
    assert.throws(() => validateProfileUpdate(legacyUser, { ...valid, email: OTHER.email }, legacyAccounts), /already uses/);
  });

  test('tolerates missing/invalid accounts list and null entries', () => {
    assert.doesNotThrow(() => validateProfileUpdate(USER, valid, undefined));
    assert.doesNotThrow(() => validateProfileUpdate(USER, valid, [null, USER]));
  });
});

describe('validateProfileUpdate – organization identity', () => {
  test('accounts with an orgId may rename the organization', () => {
    const { updates, changedFields } = validateProfileUpdate(USER, { ...valid, organization: 'Org One Renamed' }, ACCOUNTS);
    assert.equal(updates.organization, 'Org One Renamed');
    assert.deepEqual(changedFields, ['organization']);
  });

  test('legacy accounts without orgId cannot rename (their data is keyed by name)', () => {
    const legacy = { ...USER, orgId: undefined };
    assert.throws(() => validateProfileUpdate(legacy, { ...valid, organization: 'Other Name' }, [legacy]), /cannot be changed/);
    assert.doesNotThrow(() => validateProfileUpdate(legacy, { ...valid, name: 'New Name' }, [legacy]));
  });

  test('never returns id, orgId or role in updates', () => {
    const { updates } = validateProfileUpdate(USER, { ...valid, id: 'hacked', orgId: 'hacked', role: 'x' }, ACCOUNTS);
    assert.deepEqual(Object.keys(updates).sort(), ['email', 'name', 'organization']);
  });
});

describe('validateProfileUpdate – normalisation and changed fields', () => {
  test('trims name/organization and lower-cases email', () => {
    const { updates } = validateProfileUpdate(USER, { name: '  New Name ', email: ' NEW@Example.Test ', organization: ' New Org ' }, ACCOUNTS);
    assert.deepEqual(updates, { name: 'New Name', email: 'new@example.test', organization: 'New Org' });
  });

  test('reports exactly which fields changed', () => {
    assert.deepEqual(validateProfileUpdate(USER, valid, ACCOUNTS).changedFields, []);
    assert.deepEqual(validateProfileUpdate(USER, { ...valid, name: 'X' }, ACCOUNTS).changedFields, ['name']);
    assert.deepEqual(validateProfileUpdate(USER, { ...valid, email: 'new@example.test', organization: 'Y' }, ACCOUNTS).changedFields, ['email', 'organization']);
  });

  test('does not mutate its inputs', () => {
    const user = structuredClone(USER);
    const fields = { ...valid, name: ' Changed ' };
    const accounts = structuredClone(ACCOUNTS);
    validateProfileUpdate(user, fields, accounts);
    assert.deepEqual(user, USER);
    assert.equal(fields.name, ' Changed ');
    assert.deepEqual(accounts, ACCOUNTS);
  });
});

describe('isSameAccount', () => {
  test('matches by id when available, otherwise by email', () => {
    assert.equal(isSameAccount(USER, { id: 'usr_1' }), true);
    assert.equal(isSameAccount(OTHER, { id: 'usr_1', email: OTHER.email }), false);
    assert.equal(isSameAccount({ email: 'A@x.test' }, { email: 'a@x.test' }), true);
  });
});
