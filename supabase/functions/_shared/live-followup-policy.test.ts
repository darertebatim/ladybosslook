import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { liveFollowupsEnabled } from './live-followup-policy.ts';

test('IG Free Webinar follow-ups are disabled, including manual and test sends', () => {
  assert.equal(liveFollowupsEnabled('igfreewebinar'), false);
});

test('Start Ads follow-ups remain enabled', () => {
  assert.equal(liveFollowupsEnabled('startads'), true);
});

test('other webinar follow-ups remain enabled', () => {
  assert.equal(liveFollowupsEnabled('igadsfree'), true);
  assert.equal(liveFollowupsEnabled('powerfree'), true);
});