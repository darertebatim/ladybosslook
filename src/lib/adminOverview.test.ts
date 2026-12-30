import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { overviewRange, monthRange, customDateRange, comparisonDiff, overviewMonthOptions, buildOverviewTrend, leadCounts, revenueTotals, distinctStudents } from './adminOverview';

test('dashboard separates webinar signups and non-webinar leads with normalized unique emails', () => {
  const row = (email: string, source: string) => ({ email, source, submitted_at: '2026-12-27' });
  assert.deepEqual(leadCounts([row(' A@x.com ', 'igfreewebinar_registration'), row('a@x.com','igfreewebinarali_registration'), row('b@x.com','audit2027_application'), row('b@x.com','igthree_video'), row('c@x.com','igads_gifts'), row('d@x.com','webhook_purchase'), row('e@x.com','powerfree_additional_email')]), { webinar: 1, other: 1 });
});
test('Acquisition and program totals count each student once across rounds', () => {
  assert.deepEqual(distinctStudents([{ user_id:'a',program_slug:'casigads' },{ user_id:'a',program_slug:'casigads' },{ user_id:'b',program_slug:'casigads' },{ user_id:'a',program_slug:'ewc' }]), { casigads:2, ewc:1 });
});
test('PowerFree registrations and waitlist never count as webinar signups or other leads', () => {
  const row = (source: string) => ({ email: 'power@x.com', source, submitted_at: '2026-12-27' });
  assert.deepEqual(leadCounts([row('powerfree_registration'), row('powerfree_waitlist'), row('powerfree_additional_email')]), { webinar: 0, other: 0 });
});
test('Assertive Expression video leads are excluded without excluding their other campaign signups', () => {
  const row = (source: string) => ({ email: 'lead@x.com', source, submitted_at: '2026-12-27' });
  assert.deepEqual(leadCounts([row('assertive_waitlist')]), { webinar: 0, other: 0 });
  assert.deepEqual(leadCounts([row('assertive_waitlist'), row('igfreewebinar_registration'), row('audit2027_application')]), { webinar: 1, other: 1 });
});
test('revenue uses USD settlement and never treats unconverted foreign amounts as USD', () => {
  const row = (currency: string, usd_amount: number | null, status = 'paid') => ({ currency, usd_amount, amount: 10000, status, created_at:'2026-12-27' });
  assert.deepEqual(revenueTotals([row('usd',null),row('cad',7000),row('eur',null),row('usd',null,'pending')]), { revenue:170,payments:3,missing:1 });
});
test('date switcher uses inclusive local dates and equal-length previous periods', () => {
  const now = new Date(2026,11,27,15);
  const week = overviewRange('7d',now);
  assert.equal(week.since,'2026-12-21'); assert.equal(week.until,'2026-12-27'); assert.equal(week.previousSince,'2026-12-14'); assert.equal(week.previousUntil,'2026-12-20');
  assert.equal(overviewRange('month',now).since,'2026-12-01');
  assert.equal(overviewRange('30d',now).since,'2026-11-28');
  assert.equal(overviewRange('today',now).previousUntil,'2026-12-26');
});


test('year and all-time ranges use calendar boundaries and honest comparisons', () => {
  const now = new Date(2026, 11, 29, 15);
  const year = overviewRange('year', now);
  assert.equal(year.since, '2026-01-01');
  assert.equal(year.until, '2026-12-29');
  assert.equal(year.previousSince, '2025-01-01');
  assert.equal(year.previousUntil, '2025-12-29');
  assert.equal(year.hasPrevious, true);
  const all = overviewRange('all', now);
  assert.equal(all.until, '2026-12-29');
  assert.equal(all.hasPrevious, false);
});

test('month comparison uses full past months and current month to date', () => {
  const now = new Date(2026, 11, 29, 15);
  const nov = monthRange('2026-11', now);
  const dec = monthRange('2026-12', now);
  assert.equal(nov.since, '2026-11-01');
  assert.equal(nov.until, '2026-11-30');
  assert.equal(nov.isMonthToDate, false);
  assert.equal(dec.until, '2026-12-29');
  assert.equal(dec.isMonthToDate, true);
  assert.match(dec.sublabel ?? '', /Month to date/);
  assert.deepEqual(overviewMonthOptions(now, 2).map(month => month.value), ['2026-12', '2026-11']);
});

test('custom date comparison validates order and formats day counts', () => {
  assert.equal(customDateRange('2026-12-20', '2026-12-10'), null);
  assert.equal(customDateRange('2026-02-30', '2026-03-01'), null);
  const week = customDateRange('2026-12-01', '2026-12-07');
  assert.ok(week);
  assert.equal(week.since, '2026-12-01');
  assert.equal(week.until, '2026-12-07');
  assert.equal(week.sublabel, '7 days');
  assert.equal(week.isMonthToDate, false);
});

test('comparison diff formats raw delta, percentage and direction', () => {
  assert.deepEqual(comparisonDiff(150, 100, n => String(n)), { raw: '+50', percent: '+50.0%', direction: 'up' });
  assert.deepEqual(comparisonDiff(80, 100, n => String(n)), { raw: '-20', percent: '-20.0%', direction: 'down' });
  assert.deepEqual(comparisonDiff(10, 0, n => String(n)), { raw: '+10', percent: 'New', direction: 'up' });
  assert.deepEqual(comparisonDiff(0, 0, n => String(n)), { raw: '0', percent: '0%', direction: 'flat' });
});
test('year trend groups leads, revenue and Meta spend by calendar month', () => {
  const now = new Date(2026, 11, 29, 15);
  const points = buildOverviewTrend({
    period: 'year', range: overviewRange('year', now),
    leads: [{ email: 'a@x.com', source: 'igfreewebinar_registration', submitted_at: '2026-01-15T12:00:00Z' }, { email: 'a@x.com', source: 'igfreewebinarali_registration', submitted_at: '2026-01-16T12:00:00Z' }],
    orders: [{ amount: 10000, usd_amount: 10000, currency: 'usd', status: 'paid', created_at: '2026-01-15T12:00:00Z' }],
    campaigns: [{ date_start: '2026-01-15', spend: '25' }],
  });
  assert.equal(points.length, 12);
  assert.equal(points[0].date, 'January 2026');
  assert.equal(points[0].webinar, 1);
  assert.equal(points[0].revenue, 100);
  assert.equal(points[0].spend, 25);
});
