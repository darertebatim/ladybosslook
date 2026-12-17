import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { buyerEmails, greetingName, isSendableEmail, offerLink, selectRecipients } from './audience.ts';

test('a Customer Acquisition buyer is skipped under every email linked to their account', () => {
  const buyers = buyerEmails(
    [{ email: 'Pay@x.com', user_id: null }, { email: 'direct@x.com', user_id: 'u2' }],
    ['u3'],
    [
      { id: 'u1', email: 'main@x.com' },
      { id: 'u2', email: 'account2@x.com' },
      { id: 'u3', email: 'enrolled@x.com' },
      { id: 'u9', email: 'stranger@x.com' },
    ],
    [
      { primary_user_id: 'u1', email: 'pay@x.com' },
      { primary_user_id: 'u1', email: 'old@x.com' },
      { primary_user_id: 'u3', email: 'enrolled-alt@x.com' },
      { primary_user_id: 'u9', email: 'stranger-alt@x.com' },
    ],
  );
  assert.deepEqual([...buyers].sort(), [
    'account2@x.com', 'direct@x.com', 'enrolled-alt@x.com', 'enrolled@x.com', 'main@x.com', 'old@x.com', 'pay@x.com',
  ]);
});

test('buyers, applicants, unsubscribed and already-emailed people are left out and counted once', () => {
  const { recipients, counts } = selectRecipients(
    ['A@x.com', 'a@x.com', 'buyer@x.com', 'applied@x.com', 'unsub@x.com', 'sent@x.com', 'new@x.com', 'not-an-email', 'placeholder@example.com'],
    {
      buyers: new Set(['buyer@x.com']),
      applied: new Set(['applied@x.com', 'buyer@x.com']),
      unsubscribed: new Set(['unsub@x.com']),
      sent: new Set(['sent@x.com']),
    },
  );
  assert.deepEqual(recipients, ['a@x.com', 'new@x.com']);
  assert.deepEqual(counts, { total: 8, invalid: 2, buyers: 1, applied: 1, unsubscribed: 1, already_sent: 1, recipients: 2 });
});

test('placeholder and malformed addresses cannot enter a send batch', () => {
  const invalid = [
    'person@example.com', 'person@example.net', 'person@example.org',
    'person@business.test', 'person@business.invalid', 'person@localhost',
    'not-an-email', 'two@@x.com', 'missing-domain@',
  ];
  for (const email of invalid) assert.equal(isSendableEmail(email), false, email);
  for (const email of ['person@x.com', 'sara+biz@my-domain.co.uk']) {
    assert.equal(isSendableEmail(email), true, email);
  }
});

test('the offer link carries the recipient email in a form the landing page can read back', () => {
  const url = new URL(offerLink(' Sara+biz@Example.com '));
  assert.equal(url.pathname, '/l/audit2027');
  const b64 = url.searchParams.get('e')!.replace(/-/g, '+').replace(/_/g, '/');
  assert.equal(atob(b64), 'sara+biz@example.com');
  assert.equal(url.href.includes('@'), false);
});

test('the greeting uses a first name only when the saved name is safe to print', () => {
  assert.equal(greetingName('  Monire Karami '), 'Monire');
  assert.equal(greetingName('مریم'), 'مریم');
  assert.equal(greetingName('a@b.com'), '');
  assert.equal(greetingName('<b>Sara</b>'), '');
  assert.equal(greetingName('6265028538'), '');
  assert.equal(greetingName(null), '');
});
