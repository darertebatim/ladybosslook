import { useQuery } from '@tanstack/react-query';
import { FunctionsHttpError } from '@supabase/supabase-js';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { OverviewPeriod, overviewRange, leadCounts, revenueTotals, distinctStudents, OverviewLead, OverviewOrder } from '@/lib/adminOverview';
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
    queryKey: ['overview-meta', user?.id, range.since, range.until], enabled: !!user && canPayments, staleTime: 15 * 60_000, retry: false,
    queryFn: async () => {
      const read = async (since: string, until: string) => {
        const { data, error } = await supabase.functions.invoke('meta-ad-expenses', { body: { since, until, daily: true, dashboard: true } });
        if (error) { if (error instanceof FunctionsHttpError) { const details = await error.context.json().catch(() => null); throw new Error(details?.error ?? error.message); } throw error; }
        return data as { total: number; leads: number; campaigns: { date_start: string; spend: string }[]; account: { currency: string; timezone_name: string }; fetchedAt: string };
      };
      const [current, previous] = await Promise.all([read(range.since, range.until), read(range.previousSince, range.previousUntil)]);
      return { current, previous };
    },
  });
  const currentLeads = (leads.data ?? []).filter(row => new Date(row.submitted_at) >= range.start);
  const previousLeads = (leads.data ?? []).filter(row => new Date(row.submitted_at) < range.start);
  const currentOrders = (finance.data ?? []).filter(row => new Date(row.created_at) >= range.start);
  const previousOrders = (finance.data ?? []).filter(row => new Date(row.created_at) < range.start);
  const enrollments = operations.data?.enrollments ?? [];
  const acq = (start: Date, end: Date) => new Set(enrollments.filter(row => row.program_slug === 'casigads' && new Date(row.enrolled_at) >= start && new Date(row.enrolled_at) < end).map(row => row.user_id)).size;
  const trend = [];
  for (let day = range.start; day < range.end; day = addDays(day, 1)) {
    const date = getLocalDateStr(day);
    const sameDay = (value: string) => getLocalDateStr(new Date(value)) === date;
    const dayLeads = leadCounts(currentLeads.filter(row => sameDay(row.submitted_at)));
    trend.push({ date: date.slice(5), revenue: revenueTotals(currentOrders.filter(row => sameDay(row.created_at))).revenue, webinar: dayLeads.webinar, other: dayLeads.other, spend: meta.data?.current.campaigns.filter(row => row.date_start === date).reduce((sum, row) => sum + Number(row.spend), 0) ?? 0 });
  }
  return { range, isAdmin, canPayments, canReadOrders, canSupport, leads, finance, accounts, operations, meta, currentLeads: leadCounts(currentLeads), previousLeads: leadCounts(previousLeads), currentRevenue: revenueTotals(currentOrders), previousRevenue: revenueTotals(previousOrders), currentAcq: acq(range.start, range.end), previousAcq: acq(range.previousStart, range.start), trend };
}
