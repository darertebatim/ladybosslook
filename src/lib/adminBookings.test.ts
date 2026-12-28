import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { AdminBooking, bookingPhase, filterBookings, safeBookingUrl } from './adminBookings';
const now = Date.parse('2026-12-28T23:00:00Z');
const booking = (values: Partial<AdminBooking>): AdminBooking => ({ id:'1', invitee_name:'Alex', invitee_email:'alex@test.com', start_time:'2026-12-29T23:00:00Z', end_time:null, status:'active', user_id:null, program_slug:'casigads', event_name:'Analysis', join_url:null, cancel_url:null, reschedule_url:null, ...values });
test('upcoming includes sessions under way but never cancelled sessions', () => {
  assert.equal(bookingPhase(booking({ start_time:'2026-12-28T22:30:00Z', end_time:'2026-12-28T23:30:00Z' }),now),'upcoming');
  for (const status of ['canceled','cancelled']) assert.equal(bookingPhase(booking({status}),now),'cancelled');
  assert.equal(bookingPhase(booking({start_time:null}),now),'unscheduled');
  assert.equal(bookingPhase(booking({start_time:'2026-12-27T23:00:00Z'}),now),'past');
});
test('booking search, program and meeting filters combine and upcoming sorts nearest first', () => {
  const rows=[booking({id:'later',start_time:'2026-12-30T23:00:00Z'}),booking({id:'soon'}),booking({id:'other',program_slug:'ewc'}),booking({id:'cancel',status:'canceled'})];
  assert.deepEqual(filterBookings(rows,{view:'upcoming',search:' ALEX@TEST ',program:'casigads',event:'Analysis'},now).map(b=>b.id),['soon','later']);
  assert.equal(filterBookings(rows,{view:'all',search:'nobody',program:'all',event:'all'},now).length,0);
});
test('external booking actions only allow secure web links', () => {
  assert.equal(safeBookingUrl('javascript:alert(1)'),undefined);
  assert.equal(safeBookingUrl('https://calendly.com/reschedule/abc'),'https://calendly.com/reschedule/abc');
});
