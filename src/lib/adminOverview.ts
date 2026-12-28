import { addDays, differenceInCalendarDays, startOfDay, startOfMonth } from 'date-fns';
import { getLocalDateStr } from './localDate';

export type OverviewPeriod = 'today' | '7d' | '30d' | 'month';
export function overviewRange(period: OverviewPeriod, now = new Date()) {
  const end = startOfDay(now);
  const start = period === 'today' ? end : period === 'month' ? startOfMonth(now) : addDays(end, period === '7d' ? -6 : -29);
  const days = differenceInCalendarDays(end, start) + 1;
  const previousStart = addDays(start, -days);
  return { start, end: addDays(end, 1), previousStart, previousEnd: start, since: getLocalDateStr(start), until: getLocalDateStr(end), previousSince: getLocalDateStr(previousStart), previousUntil: getLocalDateStr(addDays(start, -1)) };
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
export function distinctStudents(rows: { user_id: string; program_slug: string | null }[]) {
  const byProgram: Record<string, Set<string>> = {};
  for (const row of rows) if (row.program_slug) (byProgram[row.program_slug] ??= new Set()).add(row.user_id);
  return Object.fromEntries(Object.entries(byProgram).map(([slug, users]) => [slug, users.size]));
}
export function periodChange(current: number, previous: number) {
  if (!previous) return current ? 'New this period' : 'No change';
  const change = ((current - previous) / previous) * 100;
  return `${change > 0 ? '+' : ''}${change.toFixed(1)}% vs previous period`;
}
