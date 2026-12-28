import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { belongsOnCalendar, buildEvent, eventIdFor, planSync, SyncSession } from './plan.ts';

const now = new Date('2027-01-01T00:00:00Z');
const session = (over: Partial<SyncSession> = {}): SyncSession => ({
  id: '17704430-7584-4628-8a11-9d82fe1e2dfb', title: 'Session 1', session_date: '2027-01-05T00:00:00Z',
  duration_minutes: 120, meeting_link: 'https://meet.google.com/abc', status: 'scheduled',
  roundName: 'IG ACQ 5', roundStatus: 'active', programTitle: 'IG Acquisition', ...over,
});

test('every live session maps to one stable Google-valid event id', () => {
  const id = eventIdFor(session().id);
  assert.equal(id, 'rilo1770443075844628 8a119d82fe1e2dfb'.replace(' ', ''));
  assert.match(id, /^[a-v0-9]{5,1024}$/);
});

test('the event carries the program, time, length and join link', () => {
  const e = buildEvent(session());
  assert.equal(e.summary, 'IG Acquisition — Session 1');
  assert.equal(e.start.dateTime, '2027-01-05T00:00:00.000Z');
  assert.equal(e.end.dateTime, '2027-01-05T02:00:00.000Z');
  assert.equal(e.location, 'https://meet.google.com/abc');
  assert.equal(buildEvent(session({ duration_minutes: null })).end.dateTime, '2027-01-05T01:30:00.000Z');
  assert.equal(buildEvent(session({ meeting_link: null, roundMeetLink: 'https://meet.google.com/round' })).location, 'https://meet.google.com/round');
});

test('all upcoming group sessions sync; cancelled, finished, past, ended-round and 1:1 sessions do not', () => {
  assert.equal(belongsOnCalendar(session(), now), true);
  assert.equal(belongsOnCalendar(session({ roundStatus: 'upcoming', status: 'rescheduled' }), now), true);
  assert.equal(belongsOnCalendar(session({ status: 'cancelled' }), now), false);
  assert.equal(belongsOnCalendar(session({ status: 'completed' }), now), false);
  assert.equal(belongsOnCalendar(session({ session_date: '2026-12-20T00:00:00Z' }), now), false);
  assert.equal(belongsOnCalendar(session({ roundStatus: 'completed' }), now), false);
  assert.equal(belongsOnCalendar(session({ isOneOnOne: true }), now), false);
});

test('a second run changes nothing, a moved session is updated, and a removed one is deleted', () => {
  const first = planSync([session()], [], now);
  assert.equal(first.create.length, 1);
  const onCalendar = [{ ...first.create[0] }];
  const again = planSync([session()], onCalendar, now);
  assert.deepEqual([again.create.length, again.update.length, again.remove.length, again.unchanged], [0, 0, 0, 1]);
  const moved = planSync([session({ session_date: '2027-01-06T00:00:00Z' })], onCalendar, now);
  assert.equal(moved.update.length, 1);
  assert.deepEqual(planSync([session({ status: 'cancelled' })], onCalendar, now).remove, [first.create[0].id]);
  assert.deepEqual(planSync([], onCalendar, now).remove, [first.create[0].id]);
});

test('an event deleted in Google is restored and a class already under way is never removed', () => {
  const wanted = buildEvent(session());
  assert.equal(planSync([session()], [{ ...wanted, status: 'cancelled' }], now).update.length, 1);
  const running = { ...wanted, start: { dateTime: '2026-12-31T23:00:00Z' } };
  assert.deepEqual(planSync([], [running], now).remove, []);
});
