import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { getMoodReturnTo } from './moodNavigation.ts';

test('notification-opened Mood Check In returns to Path', () => {
  assert.equal(getMoodReturnTo(null), '/app/path');
  assert.equal(getMoodReturnTo(undefined), '/app/path');
  assert.equal(getMoodReturnTo({}), '/app/path');
});

test('Mood Check In preserves an explicitly chosen return page', () => {
  assert.equal(getMoodReturnTo({ from: '/app/home' }), '/app/home');
  assert.equal(getMoodReturnTo({ from: '/app/path' }), '/app/path');
});