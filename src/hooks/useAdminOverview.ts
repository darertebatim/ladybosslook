import { useQuery } from '@tanstack/react-query';
import { FunctionsHttpError } from '@supabase/supabase-js';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import {
  OverviewPeriod,
  OverviewLead,
  OverviewOrder,
  OverviewEnrollment,
  OverviewMetaDay,
  ComparisonRange,
  overviewRange,
  leadCounts,
  revenueTotals,
  distinctStudents,
  countAcquisitionEnrollments,
  buildOverviewTrend,
} from '@/lib/adminOverview';
import { getLocalDateStr } from '@/lib/localDate';
import { addDays, startOfDay } from 'date-fns';

// Always order by a unique key; never silently stop at PostgREST's 1,000-row cap.
async function allRows<T>(makeQuery: () => any): Promise<T[]> {
  const rows: T[] = [];
  for (let offset = 0; ; offset += 1000) {
    const { data, error } = await makeQuery().range(offset, offset + 999);
    if (error) throw error;
    rows.push(...(data ?? []));
    if (!data || data.length < 1000) return rows;
  }
}
async function count(query: any) { const { count, error } = await query; if (error) throw error; return count ?? 0; }

export interface MetaOverviewReport {
  total: number;
  leads: number;
  campaigns: OverviewMetaDay[];
  account: { currency: string; timezone_name: string };
  fetchedAt: string;
}
async function readMetaReport(since: string, until: string, daily = true): Promise<MetaOverviewReport> {
  const { data, error } = await supabase.functions.invoke('meta-ad-expenses', { body: { since, until, daily, dashboard: true } });
  if (error) {
    if (error instanceof FunctionsHttpError) {
      const details = await error.context.json().catch(() => null);
      throw new Error(details?.error ?? error.message);
    }
    throw error;
  }
  return data as MetaOverviewReport;
}

export function useAdminOverview(period: OverviewPeriod) {
  const { user, isAdmin, canAccessAdminPage } = useAuth();
  const range = overviewRange(period);
  const canPayments = canAccessAdminPage('payments');
  const canReadOrders = canPayments && (isAdmin || canAccessAdminPage('support'));
  const canSupport = isAdmin || canAccessAdminPage('support');
  const leads = useQuery({
    queryKey: ['overview-leads', user?.id, range.since, range.until], enabled: !!user && isAdmin,
    queryFn: () => allRows<OverviewLead>(() => supabase.from('form_submissions').select('email,source,submitted_at').gte('submitted_at', range.previousStart.toISOString()).lt('submitted_at', range.end.toISOString()).order('id')),
  });
  const finance = useQuery({
    queryKey: ['overview-revenue', user?.id, range.since, range.until], enabled: !!user && canReadOrders,
    queryFn: () => allRows<OverviewOrder>(() => supabase.from('orders').select('amount,usd_amount,currency,status,created_at').gte('created_at', range.previousStart.toISOString()).lt('created_at', range.end.toISOString()).order('id')),
  });
  const accounts = useQuery({
    queryKey: ['overview-accounts', user?.id, range.since, range.until], enabled: !!user && (isAdmin || canAccessAdminPage('support')),
    queryFn: async () => Promise.all([range.start, range.previousStart].map((start, i) => count(supabase.from('profiles').select('id', { count: 'exact', head: true }).gte('created_at', start.toISOString()).lt('created_at', (i ? range.start : range.end).toISOString())))),
  });
  const operations = useQuery({
    queryKey: ['overview-operations', user?.id, isAdmin, canSupport, getLocalDateStr()], enabled: !!user,
    queryFn: async () => {
      const [catalog, rounds, enrollments, waitlist, sessions, chats, audits, installs, devices] = await Promise.all([
        allRows<any>(() => supabase.from('program_catalog').select('slug,title').order('id')),
        allRows<any>(() => supabase.from('program_rounds').select('id,program_slug,round_name,status').in('status', ['active', 'upcoming']).order('id')),
        isAdmin ? allRows<any>(() => supabase.from('course_enrollments').select('user_id,program_slug,enrolled_at,status').eq('status', 'active').order('id')) : null,
        isAdmin ? allRows<any>(() => supabase.from('program_waitlist').select('id,program_slug').order('id')) : null,
        (async () => { const { data, error } = await supabase.from('program_sessions').select('id,title,session_number,session_date,duration_minutes,meeting_link,program_rounds!inner(round_name,program_slug,status)').in('program_rounds.status', ['active','upcoming']).gte('session_date', new Date().toISOString()).order('session_date').limit(5); if (error) throw error; return data; })(),
        canSupport ? count(supabase.from('chat_conversations').select('id', { count: 'exact', head: true }).gt('unread_count_admin', 0)) : null,
        isAdmin ? count(supabase.from('form_submissions').select('id', { count: 'exact', head: true }).eq('source', 'audit2027_application').gte('submitted_at', addDays(startOfDay(new Date()), -6).toISOString())) : null,
        isAdmin ? count(supabase.from('app_installations').select('id', { count: 'exact', head: true }).gte('installed_at', addDays(startOfDay(new Date()), -6).toISOString())) : null,
        isAdmin ? count(supabase.from('push_subscriptions').select('id', { count: 'exact', head: true }).like('endpoint','native:%')) : null,
      ]);
      return { catalog, rounds, enrollments, waitlist, sessions, chats, audits, installs, devices, students: distinctStudents(enrollments ?? []) };
    }, staleTime: 60_000,
  });
  const meta = useQuery({
    queryKey: ['overview-meta', user?.id, range.since, range.until, range.hasPrevious], enabled: !!user && canPayments, staleTime: 15 * 60_000, retry: false,
    queryFn: async () => {
      const current = await readMetaReport(range.since, range.until);
      const previous = range.hasPrevious ? await readMetaReport(range.previousSince, range.previousUntil) : null;
      return { current, previous };
    },
  });
  const currentLeads = (leads.data ?? []).filter(row => new Date(row.submitted_at) >= range.start);
  const previousLeads = (leads.data ?? []).filter(row => new Date(row.submitted_at) < range.start);
  const currentOrders = (finance.data ?? []).filter(row => new Date(row.created_at) >= range.start);
  const previousOrders = (finance.data ?? []).filter(row => new Date(row.created_at) < range.start);
  const enrollments = operations.data?.enrollments ?? [];
  const trend = buildOverviewTrend({ period, range, leads: currentLeads, orders: currentOrders, campaigns: meta.data?.current.campaigns ?? [] });
  return {
    range, isAdmin, canPayments, canReadOrders, canSupport, leads, finance, accounts, operations, meta,
    currentLeads: leadCounts(currentLeads), previousLeads: leadCounts(previousLeads),
    currentRevenue: revenueTotals(currentOrders), previousRevenue: revenueTotals(previousOrders),
    currentAcq: countAcquisitionEnrollments(enrollments, range.start, range.end),
    previousAcq: countAcquisitionEnrollments(enrollments, range.previousStart, range.start),
    trend, trendGranularity: period === 'year' || period === 'all' ? 'monthly' : 'daily',
  };
}

export function useAdminMonthComparison(first: ComparisonRange | null, second: ComparisonRange | null, enabled: boolean) {
  const { user, isAdmin, canAccessAdminPage } = useAuth();
  const samePeriod = !!first && !!second && first.since === second.since && first.until === second.until;
  const valid = !!first && !!second && !samePeriod;
  const firstKey = first ? `${first.since}:${first.until}` : '';
  const secondKey = second ? `${second.since}:${second.until}` : '';
  const active = enabled && valid && !!user;
  const canPayments = canAccessAdminPage('payments');
  const canReadOrders = canPayments && (isAdmin || canAccessAdminPage('support'));
  const canSupport = isAdmin || canAccessAdminPage('support');
  const leads = useQuery({
    queryKey: ['overview-compare-leads', user?.id, firstKey, secondKey], enabled: active && isAdmin,
    queryFn: async () => Promise.all([first!, second!].map(range => allRows<OverviewLead>(() => supabase.from('form_submissions').select('email,source,submitted_at').gte('submitted_at', range.start.toISOString()).lt('submitted_at', range.end.toISOString()).order('id')))),
  });
  const finance = useQuery({
    queryKey: ['overview-compare-revenue', user?.id, firstKey, secondKey], enabled: active && canReadOrders,
    queryFn: async () => Promise.all([first!, second!].map(range => allRows<OverviewOrder>(() => supabase.from('orders').select('amount,usd_amount,currency,status,created_at').gte('created_at', range.start.toISOString()).lt('created_at', range.end.toISOString()).order('id')))),
  });
  const enrollments = useQuery({
    queryKey: ['overview-compare-enrollments', user?.id, firstKey, secondKey], enabled: active && isAdmin,
    queryFn: async () => Promise.all([first!, second!].map(range => allRows<OverviewEnrollment>(() => supabase.from('course_enrollments').select('user_id,program_slug,enrolled_at,status').eq('program_slug', 'casigads').neq('status', 'cancelled').gte('enrolled_at', range.start.toISOString()).lt('enrolled_at', range.end.toISOString()).order('id')))),
  });
  const accounts = useQuery({
    queryKey: ['overview-compare-accounts', user?.id, firstKey, secondKey], enabled: active && canSupport,
    queryFn: async () => Promise.all([first!, second!].map(range => count(supabase.from('profiles').select('id', { count: 'exact', head: true }).gte('created_at', range.start.toISOString()).lt('created_at', range.end.toISOString())))),
  });
  const meta = useQuery({
    queryKey: ['overview-compare-meta', user?.id, firstKey, secondKey], enabled: active && canPayments, staleTime: 15 * 60_000, retry: false,
    queryFn: async () => {
      const [firstReport, secondReport] = await Promise.all([readMetaReport(first!.since, first!.until, false), readMetaReport(second!.since, second!.until, false)]);
      return { first: firstReport, second: secondReport };
    },
  });
  const metrics = (range: ComparisonRange | null, index: 0 | 1) => {
    const leadRows = leads.data?.[index] ?? [];
    const orderRows = finance.data?.[index] ?? [];
    const enrollmentRows = enrollments.data?.[index] ?? [];
    const revenue = revenueTotals(orderRows);
    const report = index === 0 ? meta.data?.first : meta.data?.second;
    return {
      revenue: revenue.revenue, payments: revenue.payments, missing: revenue.missing,
      ...leadCounts(leadRows),
      acquisition: range ? countAcquisitionEnrollments(enrollmentRows, range.start, range.end) : 0,
      accounts: accounts.data?.[index] ?? 0,
      metaSpend: report?.total ?? 0, metaLeads: report?.leads ?? 0,
      currency: report?.account.currency ?? 'USD',
    };
  };
  const queries = [leads, finance, enrollments, accounts, meta];
  return {
    first, second, valid, samePeriod, isAdmin, canPayments, canReadOrders, canSupport,
    firstMetrics: metrics(first, 0), secondMetrics: metrics(second, 1),
    leads, finance, enrollments, accounts, meta, queries,
    isLoading: active && (leads.isLoading || finance.isLoading || enrollments.isLoading || accounts.isLoading || meta.isLoading),
    isError: active && (leads.isError || finance.isError || enrollments.isError || accounts.isError || meta.isError),
  };
}
