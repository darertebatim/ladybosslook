import { addDays, addMonths, differenceInCalendarDays, format, startOfDay, startOfMonth, startOfYear, subMonths, subYears } from 'date-fns';
import { getLocalDateStr } from './localDate';

export type OverviewPeriod = 'today' | '7d' | '30d' | 'month' | 'year' | 'all';

// All-time reports include the complete recorded history of this business.
const ALL_TIME_START = new Date(2000, 0, 1);

export function overviewRange(period: OverviewPeriod, now = new Date()) {
  const end = startOfDay(now);
  const tomorrow = addDays(end, 1);
  if (period === 'all') {
    const start = ALL_TIME_START;
    return {
      start, end: tomorrow, previousStart: start, previousEnd: start,
      since: getLocalDateStr(start), until: getLocalDateStr(end),
      previousSince: getLocalDateStr(start), previousUntil: getLocalDateStr(start),
      hasPrevious: false, comparisonLabel: 'All recorded totals; no previous-period comparison',
    };
  }
  if (period === 'year') {
    const start = startOfYear(now);
    const previousStart = startOfYear(subYears(now, 1));
    const previousEnd = addDays(subYears(end, 1), 1);
    return {
      start, end: tomorrow, previousStart, previousEnd,
      since: getLocalDateStr(start), until: getLocalDateStr(end),
      previousSince: getLocalDateStr(previousStart), previousUntil: getLocalDateStr(addDays(previousEnd, -1)),
      hasPrevious: true, comparisonLabel: 'Same elapsed period last year',
    };
  }
  const start = period === 'today' ? end : period === 'month' ? startOfMonth(now) : addDays(end, period === '7d' ? -6 : -29);
  const days = differenceInCalendarDays(end, start) + 1;
  const previousStart = addDays(start, -days);
  return {
    start, end: tomorrow, previousStart, previousEnd: start,
    since: getLocalDateStr(start), until: getLocalDateStr(end),
    previousSince: getLocalDateStr(previousStart), previousUntil: getLocalDateStr(addDays(start, -1)),
    hasPrevious: true, comparisonLabel: `Previous ${days}-day period`,
  };
}

export function isMonthKey(value: string | null): value is string {
  if (!value || !/^\d{4}-(0[1-9]|1[0-2])$/.test(value)) return false;
  const [year, month] = value.split('-').map(Number);
  const date = new Date(year, month - 1, 1);
  return date.getFullYear() === year && date.getMonth() === month - 1;
}

export function monthLabel(key: string) {
  if (!isMonthKey(key)) return key;
  const [year, month] = key.split('-').map(Number);
  return format(new Date(year, month - 1, 1), 'MMMM yyyy');
}

export function isDateKey(value: string | null): value is string {
  if (!value || !/^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(value)) return false;
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(year, month - 1, day);
  return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day;
}

export interface ComparisonRange {
  label: string;
  sublabel?: string;
  start: Date;
  end: Date;
  since: string;
  until: string;
  isMonthToDate: boolean;
}

export function overviewMonthOptions(now = new Date(), count = 24) {
  return Array.from({ length: count }, (_, index) => {
    const date = subMonths(startOfMonth(now), index);
    const value = getLocalDateStr(date).slice(0, 7);
    return { value, label: monthLabel(value) };
  });
}

export function monthRange(key: string, now = new Date()): ComparisonRange & { key: string } {
  if (!isMonthKey(key)) throw new Error('Invalid month');
  const [year, month] = key.split('-').map(Number);
  const start = new Date(year, month - 1, 1);
  const next = new Date(year, month, 1);
  const currentMonth = getLocalDateStr(now).slice(0, 7);
  const isMonthToDate = key === currentMonth;
  const end = isMonthToDate ? addDays(startOfDay(now), 1) : next;
  const lastDay = addDays(end, -1);
  return {
    key,
    label: monthLabel(key),
    sublabel: isMonthToDate ? `${format(start, 'MMM d')} – ${format(lastDay, 'MMM d')} · Month to date` : undefined,
    start,
    end,
    since: getLocalDateStr(start),
    until: getLocalDateStr(lastDay),
    isMonthToDate,
  };
}

export function customDateRange(since: string, until: string): ComparisonRange | null {
  if (!isDateKey(since) || !isDateKey(until)) return null;
  const [y1, m1, d1] = since.split('-').map(Number);
  const [y2, m2, d2] = until.split('-').map(Number);
  const start = new Date(y1, m1 - 1, d1);
  const endDay = new Date(y2, m2 - 1, d2);
  if (start > endDay) return null;
  const days = differenceInCalendarDays(endDay, start) + 1;
  const sameYear = y1 === y2;
  const label = since === until
    ? format(start, 'MMM d, yyyy')
    : sameYear
      ? `${format(start, 'MMM d')} – ${format(endDay, 'MMM d, yyyy')}`
      : `${format(start, 'MMM d, yyyy')} – ${format(endDay, 'MMM d, yyyy')}`;
  return {
    label,
    sublabel: `${days} ${days === 1 ? 'day' : 'days'}`,
    start,
    end: addDays(endDay, 1),
    since,
    until,
    isMonthToDate: false,
  };
}

export function comparisonDiff(current: number, previous: number, formatValue: (n: number) => string) {
  const delta = current - previous;
  const direction: 'up' | 'down' | 'flat' = delta > 0 ? 'up' : delta < 0 ? 'down' : 'flat';
  const raw = delta === 0 ? '0' : `${delta > 0 ? '+' : '-'}${formatValue(Math.abs(delta))}`;
  const percent = !previous
    ? (current ? 'New' : '0%')
    : `${delta > 0 ? '+' : ''}${(((current - previous) / previous) * 100).toFixed(1)}%`;
  return { raw, percent, direction };
}

// Signup sources only: interest, gifts, purchases and recovery-email rows are not registrations.
export const WEBINAR_SIGNUP_SOURCES = ['sixtraps_registration', 'smartinsta_registration', 'igads_registration', 'aliagads_registration', 'igfreewebinar_registration', 'igfreewebinarali_registration', 'startads_registration', 'powerfree_registration', 'freelive'];
const NON_LEAD_SOURCES = new Set(['igads_gifts', 'webhook_purchase', 'workshop_purchase', 'workshop_test', 'powerfree_additional_email', 'igads_additional_email', 'sixtraps_additional_email', 'smartinsta_additional_email']);
const EXCLUDED_CAMPAIGN_SOURCES = new Set(['powerfree_registration', 'powerfree_waitlist', 'assertive_waitlist']);
export interface OverviewLead { email: string | null; source: string | null; submitted_at: string }
export function leadCounts(rows: OverviewLead[]) {
  const webinar = new Set<string>(), other = new Set<string>();
  for (const row of rows) {
    const email = row.email?.trim().toLowerCase();
    if (!email || !row.source || EXCLUDED_CAMPAIGN_SOURCES.has(row.source)) continue;
    if (WEBINAR_SIGNUP_SOURCES.includes(row.source)) webinar.add(email);
    else if (!NON_LEAD_SOURCES.has(row.source) && !row.source.endsWith('_additional_email')) other.add(email);
  }
  return { webinar: webinar.size, other: other.size };
}
export interface OverviewOrder { amount: number; usd_amount: number | null; currency: string; status: string; created_at: string }
export function revenueTotals(rows: OverviewOrder[]) {
  const paid = rows.filter(row => ['paid', 'completed', 'partially_refunded', 'refunded'].includes(row.status));
  const missing = paid.filter(row => row.usd_amount == null && row.currency?.toLowerCase() !== 'usd');
  return { revenue: paid.reduce((sum, row) => sum + (row.usd_amount ?? (row.currency?.toLowerCase() === 'usd' ? row.amount : 0)), 0) / 100, payments: paid.length, missing: missing.length };
}
export interface OverviewEnrollment { user_id: string; program_slug: string | null; enrolled_at: string; status?: string }
export function distinctStudents(rows: { user_id: string; program_slug: string | null }[]) {
  const byProgram: Record<string, Set<string>> = {};
  for (const row of rows) if (row.program_slug) (byProgram[row.program_slug] ??= new Set()).add(row.user_id);
  return Object.fromEntries(Object.entries(byProgram).map(([slug, users]) => [slug, users.size]));
}
export function countAcquisitionEnrollments(rows: OverviewEnrollment[], start: Date, end: Date) {
  return new Set(rows.filter(row => row.program_slug === 'casigads' && new Date(row.enrolled_at) >= start && new Date(row.enrolled_at) < end).map(row => row.user_id)).size;
}
export interface OverviewMetaDay { date_start: string; spend: string }
export interface OverviewTrendPoint { date: string; revenue: number; webinar: number; other: number; spend: number }
export function buildOverviewTrend({ period, range, leads, orders, campaigns }: {
  period: OverviewPeriod;
  range: ReturnType<typeof overviewRange>;
  leads: OverviewLead[];
  orders: OverviewOrder[];
  campaigns: OverviewMetaDay[];
}): OverviewTrendPoint[] {
  const monthly = period === 'year' || period === 'all';
  if (!monthly) {
    const points: OverviewTrendPoint[] = [];
    for (let day = range.start; day < range.end; day = addDays(day, 1)) {
      const date = getLocalDateStr(day);
      const sameDay = (value: string) => getLocalDateStr(new Date(value)) === date;
      const dayLeads = leadCounts(leads.filter(row => sameDay(row.submitted_at)));
      points.push({ date: date.slice(5), revenue: revenueTotals(orders.filter(row => sameDay(row.created_at))).revenue, webinar: dayLeads.webinar, other: dayLeads.other, spend: campaigns.filter(row => row.date_start === date).reduce((sum, row) => sum + Number(row.spend), 0) });
    }
    return points;
  }

  const keys = new Set<string>();
  if (period === 'year') {
    for (let month = startOfMonth(range.start); month < range.end; month = addMonths(month, 1)) keys.add(getLocalDateStr(month).slice(0, 7));
  } else {
    for (const row of leads) keys.add(getLocalDateStr(new Date(row.submitted_at)).slice(0, 7));
    for (const row of orders) keys.add(getLocalDateStr(new Date(row.created_at)).slice(0, 7));
    for (const row of campaigns) keys.add(row.date_start.slice(0, 7));
    keys.add(getLocalDateStr(addDays(range.end, -1)).slice(0, 7));
  }
  return [...keys].sort().map(key => {
    const inMonth = (value: string) => getLocalDateStr(new Date(value)).slice(0, 7) === key;
    const monthLeads = leadCounts(leads.filter(row => inMonth(row.submitted_at)));
    return {
      date: monthLabel(key),
      revenue: revenueTotals(orders.filter(row => inMonth(row.created_at))).revenue,
      webinar: monthLeads.webinar,
      other: monthLeads.other,
      spend: campaigns.filter(row => row.date_start.slice(0, 7) === key).reduce((sum, row) => sum + Number(row.spend), 0),
    };
  });
}
export function periodChange(current: number, previous: number) {
  if (!previous) return current ? 'New this period' : 'No change';
  const change = ((current - previous) / previous) * 100;
  return `${change > 0 ? '+' : ''}${change.toFixed(1)}% vs previous period`;
}
