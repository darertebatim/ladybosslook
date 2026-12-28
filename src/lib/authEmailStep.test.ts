import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { isValidEmail, resolveAuthMode } from './authEmailStep.ts';

test('isValidEmail accepts normal addresses and rejects blanks', () => {
  assert.equal(isValidEmail('  Ali@Example.com  '), true);
  assert.equal(isValidEmail(''), false);
  assert.equal(isValidEmail('   '), false);
  assert.equal(isValidEmail('ali@example'), false);
  assert.equal(isValidEmail('ali at example.com'), false);
});

test('an existing email with a password goes to sign in', () => {
  assert.deepEqual(resolveAuthMode({ exists: true, hasPassword: true }), {
    mode: 'login',
    socialOnly: false,
  });
});

test('an existing email without a password is flagged as social-only', () => {
  assert.deepEqual(resolveAuthMode({ exists: true, hasPassword: false }), {
    mode: 'login',
    socialOnly: true,
  });
});

test('a new email goes to create account', () => {
  assert.deepEqual(resolveAuthMode({ exists: false }), { mode: 'signup', socialOnly: false });
});

test('a failed check falls back to the combined form', () => {
  assert.deepEqual(resolveAuthMode(null), { mode: 'unknown', socialOnly: false });
  assert.deepEqual(resolveAuthMode(undefined), { mode: 'unknown', socialOnly: false });
  assert.deepEqual(resolveAuthMode({}), { mode: 'unknown', socialOnly: false });
});
