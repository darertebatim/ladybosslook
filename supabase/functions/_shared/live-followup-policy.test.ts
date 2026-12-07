import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { liveFollowupsEnabled, followupDue, liveGiftEmails, eligibleFollowupEmails } from './live-followup-policy.ts';
import { registeredGiftEmails } from './webinar-campaign.ts';
import { IGFREE_OFFER_URL, igFreeWhatsAppUrl } from './igfree-followup-emails.ts';

test('IG Free Webinar direct offer follow-ups are enabled', () => {
  assert.equal(liveFollowupsEnabled('igfreewebinar'), true);
});

test('Start Ads follow-ups remain enabled', () => {
  assert.equal(liveFollowupsEnabled('startads'), true);
});

test('other webinar follow-ups remain enabled', () => {
  assert.equal(liveFollowupsEnabled('igadsfree'), true);
  assert.equal(liveFollowupsEnabled('powerfree'), true);
});

const start = '2026-12-10T18:00:00Z';
test('first IG Free email becomes due at 2h, never before or as legacy 3h', () => {
  assert.equal(followupDue('igfreewebinar', '2h', start, Date.parse('2026-12-10T19:59:59Z')), false);
  assert.equal(followupDue('igfreewebinar', '2h', start, Date.parse('2026-12-10T20:00:00Z')), true);
  assert.equal(followupDue('igfreewebinar', '3h', start, Date.parse('2026-12-10T21:00:00Z')), false);
});
test('second IG Free email becomes due 24h after start, not 24h after email 1', () => {
  assert.equal(followupDue('igfreewebinar', '24h', start, Date.parse('2026-12-11T17:59:59Z')), false);
  assert.equal(followupDue('igfreewebinar', '24h', start, Date.parse('2026-12-11T18:00:00Z')), true);
});
test('only registered live gift submitters from the exact round qualify', () => {
  const gifts = liveGiftEmails([
    { email: ' ATTENDEE@x.com ', round_id: 'morning', submitted_at: '2026-12-10T19:30:00Z' },
    { email: 'wrong@x.com', round_id: 'noon', submitted_at: '2026-12-10T19:30:00Z' },
    { email: 'late@x.com', round_id: 'morning', submitted_at: '2026-12-10T20:00:01Z' },
    { email: 'unregistered@x.com', round_id: null, submitted_at: '2026-12-10T19:30:00Z' },
  ], 'morning', start);
  assert.deepEqual(registeredGiftEmails(gifts, ['attendee@x.com', 'wrong@x.com', 'late@x.com', 'absent@x.com']), ['attendee@x.com']);
});
test('buyers, unsubscribed and already sent recipients are excluded and duplicates removed', () => {
  assert.deepEqual(eligibleFollowupEmails(['buyer@x.com', 'unsub@x.com', 'sent@x.com', 'eligible@x.com', 'eligible@x.com'], new Set(['unsub@x.com']), new Set(['sent@x.com']), new Set(['buyer@x.com'])), ['eligible@x.com']);
});
test('IG Free offer and obstacle support destinations use the approved URLs', () => {
  assert.equal(IGFREE_OFFER_URL, 'https://ladybosslook.com/casigads/ig-ads-webinar');
  assert.equal(new URL(igFreeWhatsAppUrl('24h')).pathname, '/16265028538');
});