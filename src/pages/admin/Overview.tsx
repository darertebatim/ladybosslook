import { Link, useSearchParams } from 'react-router-dom';
import { CalendarDays, ChevronRight, RefreshCw, Video, ArrowUpRight, DollarSign, Megaphone, Users, GraduationCap, UserPlus, Mail, MessageCircle, ListChecks, Smartphone, ArrowLeftRight } from 'lucide-react';
import { ResponsiveContainer, CartesianGrid, XAxis, YAxis, Tooltip, LineChart, Line, Legend } from 'recharts';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { useAdminOverview, useAdminMonthComparison } from '@/hooks/useAdminOverview';
import { OverviewPeriod, periodChange, overviewMonthOptions, monthRange, customDateRange, isDateKey } from '@/lib/adminOverview';
import { OverviewMonthComparison, CompareMode } from '@/components/admin/OverviewMonthComparison';

const periods: { value: OverviewPeriod; label: string }[] = [{ value: 'today', label: 'Today' }, { value: '7d', label: '7 days' }, { value: '30d', label: '30 days' }, { value: 'month', label: 'This month' }, { value: 'year', label: 'This year' }, { value: 'all', label: 'All time' }];
const number = (value: number) => value.toLocaleString('en-US');
const money = (value: number, currency = 'USD') => new Intl.NumberFormat('en-US', { style: 'currency', currency, maximumFractionDigits: 0 }).format(value);
function Metric({ title, value, change, note, icon: Icon, loading, error }: { title: string; value: string; change?: string; note?: string; icon: any; loading?: boolean; error?: boolean }) {
  return <Card><CardContent className="p-4 sm:p-5"><div className="flex items-center justify-between gap-2"><p className="text-sm font-medium">{title}</p><Icon className="h-4 w-4 text-primary" /></div><p className="mt-3 text-3xl font-bold tracking-tight tabular-nums">{error ? '—' : loading ? '…' : value}</p><p className="mt-2 text-xs">{error ? 'Unavailable — try Refresh' : loading ? 'Loading…' : change}</p>{note && <p className="mt-1 text-xs text-muted-foreground">{note}</p>}</CardContent></Card>;
}
export default function Overview() {
  const [params, setParams] = useSearchParams();
  const period = periods.find(item => item.value === params.get('period'))?.value ?? 'month';
  const d = useAdminOverview(period);
  const monthOptions = overviewMonthOptions();
  const currentMonth = monthOptions[0].value;
  const previousMonth = monthOptions[1]?.value ?? currentMonth;
  const requestedFirstMonth = params.get('monthA');
  const requestedSecondMonth = params.get('monthB');
  const firstMonth = requestedFirstMonth && monthOptions.some(item => item.value === requestedFirstMonth) ? requestedFirstMonth : previousMonth;
  const secondMonth = requestedSecondMonth && monthOptions.some(item => item.value === requestedSecondMonth) ? requestedSecondMonth : currentMonth;
  const compare = params.get('compare') === '1';
  const compareMode: CompareMode = params.get('compareMode') === 'dates' ? 'dates' : 'months';
  const defaultFirst = monthRange(firstMonth);
  const defaultSecond = monthRange(secondMonth);
  const fromA = isDateKey(params.get('fromA')) ? params.get('fromA')! : defaultFirst.since;
  const toA = isDateKey(params.get('toA')) ? params.get('toA')! : defaultFirst.until;
  const fromB = isDateKey(params.get('fromB')) ? params.get('fromB')! : defaultSecond.since;
  const toB = isDateKey(params.get('toB')) ? params.get('toB')! : defaultSecond.until;
  const firstCompareRange = compareMode === 'months' ? defaultFirst : customDateRange(fromA, toA);
  const secondCompareRange = compareMode === 'months' ? defaultSecond : customDateRange(fromB, toB);
  const comparison = useAdminMonthComparison(firstCompareRange, secondCompareRange, compare);
  const queries = [d.leads, d.finance, d.accounts, d.operations, d.meta, ...comparison.queries];
  const refreshing = queries.some(query => query.isFetching);
  const refresh = () => { queries.filter(query => query.data !== undefined || query.isError || query.isLoading && query.fetchStatus !== 'idle').forEach(query => void query.refetch()); };
  const ops = d.operations.data;
  const meta = d.meta.data;
  const metric = (current: number, previous: number) => d.range.hasPrevious ? periodChange(current, previous) : 'All recorded totals';
  const setParam = (key: string, value: string | null) => setParams(previous => { const next = new URLSearchParams(previous); if (value) next.set(key, value); else next.delete(key); return next; });
  const rangeText = period === 'all' ? `All recorded activity · Through ${d.range.until}` : `${d.range.since} — ${d.range.until}`;
  const revenueComplete = !d.currentRevenue.missing && !d.previousRevenue.missing;
  const metaUsd = meta?.current.account.currency === 'USD';
  return <div className="space-y-5">
    <div className="flex flex-wrap items-center justify-between gap-4"><div><h2 className="text-2xl font-bold">Business Overview</h2><p className="mt-1 text-sm text-muted-foreground">{rangeText} · Your business at a glance</p></div><Button variant="outline" onClick={refresh} disabled={refreshing}><RefreshCw className={`mr-2 h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} />Refresh</Button></div>
    <div className="flex flex-wrap gap-2" aria-label="Reporting period">{periods.map(item => <Button key={item.value} variant={period === item.value ? 'default' : 'outline'} aria-pressed={period === item.value} onClick={() => setParam('period', item.value)}>{item.label}</Button>)}<Button variant={compare ? 'default' : 'outline'} aria-pressed={compare} onClick={() => setParam('compare', compare ? null : '1')}><ArrowLeftRight className="mr-2 h-4 w-4" />Compare months</Button></div>
    {compare && (
      <OverviewMonthComparison
        mode={compareMode}
        onModeChange={mode => setParam('compareMode', mode === 'dates' ? 'dates' : null)}
        months={monthOptions}
        firstMonth={firstMonth}
        secondMonth={secondMonth}
        onFirstMonthChange={value => setParam('monthA', value)}
        onSecondMonthChange={value => setParam('monthB', value)}
        fromA={fromA}
        toA={toA}
        fromB={fromB}
        toB={toB}
        onCustomDateChange={(key, value) => setParam(key, value || null)}
        onClose={() => setParam('compare', null)}
        comparison={comparison}
      />
    )}
    <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
      {d.canPayments && <Metric title="Revenue & payments" icon={DollarSign} loading={d.finance.isLoading} error={d.finance.isError || !d.canReadOrders} value={money(d.currentRevenue.revenue)} change={revenueComplete ? metric(d.currentRevenue.revenue, d.previousRevenue.revenue) : 'Partial USD total'} note={`${number(d.currentRevenue.payments)} payments · Before refunds${d.currentRevenue.missing ? ` · ${d.currentRevenue.missing} awaiting USD conversion` : ''}`} />}
      {d.canPayments && <><Metric title="Meta Ad Spend" icon={Megaphone} loading={d.meta.isLoading} error={d.meta.isError} value={money(meta?.current.total ?? 0, meta?.current.account.currency)} change={meta ? metric(meta.current.total, meta.previous?.total ?? 0) : undefined} note="Reported spend, excluding billing charges/taxes" /><Metric title="Meta Leads" icon={Users} loading={d.meta.isLoading} error={d.meta.isError} value={number(meta?.current.leads ?? 0)} change={meta ? metric(meta.current.leads, meta.previous?.leads ?? 0) : undefined} note="Meta-reported lead events, not unique people" /></>}
      <Metric title="Webinar signups" icon={CalendarDays} loading={d.leads.isLoading} error={d.leads.isError || !d.isAdmin} value={number(d.currentLeads.webinar)} change={metric(d.currentLeads.webinar, d.previousLeads.webinar)} note="Unique emails · All webinar signup pages" />
      <Metric title="Other leads" icon={Mail} loading={d.leads.isLoading} error={d.leads.isError || !d.isAdmin} value={number(d.currentLeads.other)} change={metric(d.currentLeads.other, d.previousLeads.other)} note="Unique emails · Non-webinar forms" />
      <Metric title="Acquisition enrollments" icon={GraduationCap} loading={d.operations.isLoading} error={d.operations.isError || !d.isAdmin} value={number(d.currentAcq)} change={metric(d.currentAcq, d.previousAcq)} note="Unique students enrolled in this period · Active" />
      <Metric title="New Rilo accounts" icon={UserPlus} loading={d.accounts.isLoading} error={d.accounts.isError || !(d.isAdmin || d.canSupport)} value={number(d.accounts.data?.[0] ?? 0)} change={metric(d.accounts.data?.[0] ?? 0, d.accounts.data?.[1] ?? 0)} />
    </div>
    {d.meta.isError && d.canPayments && <p role="alert" className="text-sm text-destructive">Meta report: {d.meta.error.message}</p>}
    {d.operations.isError && <p role="alert" className="text-sm text-destructive">Unable to load programs, sessions or attention counts. Please refresh.</p>}
    <Card><CardContent className="flex flex-wrap items-center gap-x-6 gap-y-3 p-4"><p className="font-semibold">Needs your attention</p>{d.canSupport && <Link className="flex min-h-10 items-center gap-2 text-sm active:text-primary" to="/admin/support"><MessageCircle className="h-4 w-4" /><strong>{ops ? number(ops.chats ?? 0) : '—'}</strong> unread chats<ChevronRight className="h-4 w-4" /></Link>}{d.isAdmin && <><Link className="flex min-h-10 items-center gap-2 text-sm active:text-primary" to="/admin/programs"><ListChecks className="h-4 w-4" /><strong>{ops ? number(ops.waitlist?.length ?? 0) : '—'}</strong> waitlist requests<ChevronRight className="h-4 w-4" /></Link><Link className="flex min-h-10 items-center gap-2 text-sm active:text-primary" to="/admin/leads?tab=audit2027"><Mail className="h-4 w-4" /><strong>{ops ? number(ops.audits ?? 0) : '—'}</strong> Audit applications · last 7 days<ChevronRight className="h-4 w-4" /></Link></>}</CardContent></Card>
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
      <Card><CardHeader><CardTitle className="text-lg">Revenue & leads trend</CardTitle><p className="text-xs text-muted-foreground">{d.trendGranularity === 'monthly' ? 'Monthly totals' : 'Daily totals'} · Leads are unique within each {d.trendGranularity === 'monthly' ? 'month' : 'day'}{meta && ` · Meta dates: ${meta.current.account.timezone_name}`}</p></CardHeader><CardContent><div className="h-64 w-full" role="img" aria-label={`${d.trendGranularity === 'monthly' ? 'Monthly' : 'Daily'} revenue, webinar signups and other leads trend`}><ResponsiveContainer width="100%" height="100%"><LineChart data={d.trend} margin={{ top: 10, right: 8, bottom: 0, left: -15 }}><CartesianGrid strokeDasharray="3 3" vertical={false} /><XAxis dataKey="date" tick={{ fontSize: 11 }} /><YAxis yAxisId="money" tick={{ fontSize: 11 }} hide={!d.canReadOrders} /><YAxis yAxisId="leads" orientation="right" tick={{ fontSize: 11 }} allowDecimals={false} /><Tooltip /><Legend wrapperStyle={{ fontSize: 12 }} />{d.canReadOrders && !d.finance.isError && revenueComplete && <Line yAxisId="money" dataKey="revenue" name="Revenue (USD)" stroke="hsl(var(--primary))" strokeWidth={2} dot={false} />}{d.canPayments && metaUsd && !d.meta.isError && <Line yAxisId="money" dataKey="spend" name="Meta spend (USD)" stroke="hsl(var(--foreground))" strokeDasharray="4 4" dot={false} />}{d.isAdmin && !d.leads.isError && <><Line yAxisId="leads" dataKey="webinar" name="Webinar signups" stroke="hsl(var(--chart-2, 173 58% 39%))" strokeWidth={2} dot={false} /><Line yAxisId="leads" dataKey="other" name="Other leads" stroke="hsl(var(--chart-3, 197 37% 24%))" strokeWidth={2} dot={false} /></>}</LineChart></ResponsiveContainer></div>{d.leads.isError && <p className="text-xs text-destructive">Lead trend unavailable.</p>}{d.finance.isError && <p className="text-xs text-destructive">Revenue trend unavailable.</p>}{!revenueComplete && <p className="text-xs">Revenue trend hidden until all payments have USD conversion.</p>}</CardContent></Card>
      <Card><CardHeader><CardTitle className="flex items-center gap-2 text-lg"><CalendarDays className="h-5 w-5 text-primary" />Next live sessions</CardTitle></CardHeader><CardContent className="space-y-3">{d.operations.isLoading ? <p className="text-sm">Loading sessions…</p> : !ops?.sessions?.length ? <p className="text-sm">{d.operations.isError ? 'Sessions unavailable' : 'No upcoming sessions'}</p> : ops.sessions.map(session => { const round = session.program_rounds; return <div key={session.id} className="flex items-center justify-between gap-3 border-b pb-3 last:border-0"><div className="min-w-0"><p className="text-sm font-semibold">{session.title || `Session ${session.session_number ?? ''}`}</p><p className="mt-1 text-xs">{ops.catalog.find(program => program.slug === round?.program_slug)?.title ?? round?.program_slug}</p><p className="mt-1 text-xs text-muted-foreground">{new Date(session.session_date).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}{session.duration_minutes ? ` · ${session.duration_minutes} min` : ''}</p></div>{session.meeting_link && /^https?:\/\//i.test(session.meeting_link) && <Button asChild size="sm" variant="outline"><a href={session.meeting_link} target="_blank" rel="noreferrer"><Video className="mr-1 h-4 w-4" />Join</a></Button>}</div>; })}</CardContent></Card>
    </div>
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
      <Card><CardHeader className="flex-row items-center justify-between"><CardTitle className="text-lg">Programs at a glance</CardTitle><Button variant="ghost" size="sm" asChild><Link to="/admin/programs">Programs<ArrowUpRight className="ml-1 h-4 w-4" /></Link></Button></CardHeader><CardContent>{!d.isAdmin ? <p className="text-sm">Business-wide student counts require admin access.</p> : d.operations.isLoading ? <p className="text-sm">Loading programs…</p> : <div className="max-h-72 overflow-y-auto">{(ops?.catalog ?? []).filter(program => (ops?.students[program.slug] ?? 0) || ops?.rounds.some(round => round.program_slug === program.slug) || ops?.waitlist?.some(row => row.program_slug === program.slug)).sort((a,b) => (ops?.students[b.slug] ?? 0) - (ops?.students[a.slug] ?? 0)).map(program => <div key={program.slug} className="flex items-center justify-between gap-3 border-b py-3 last:border-0"><div className="min-w-0"><p className="text-sm font-semibold">{program.title}</p><p className="mt-1 text-xs text-muted-foreground">{ops.rounds.filter(round => round.program_slug === program.slug && round.status === 'active').map(round => round.round_name).join(' · ') || 'No active round'} · {ops.waitlist?.filter(row => row.program_slug === program.slug).length ?? 0} waitlist</p></div><div className="shrink-0 text-right"><p className="text-lg font-bold tabular-nums">{number(ops.students[program.slug] ?? 0)}</p><p className="text-xs">active students</p></div></div>)}</div>}</CardContent></Card>
      <Card><CardHeader><CardTitle className="flex items-center gap-2 text-lg"><Smartphone className="h-5 w-5 text-primary" />App health</CardTitle></CardHeader><CardContent className="space-y-5"><div><p className="text-3xl font-bold tabular-nums">{d.isAdmin && ops ? number(ops.installs ?? 0) : '—'}</p><p className="mt-1 text-sm">First app opens · last 7 days</p><p className="mt-1 text-xs text-muted-foreground">Tracked installations, not official store downloads.</p></div><div><p className="text-3xl font-bold tabular-nums">{d.isAdmin && ops ? number(ops.devices ?? 0) : '—'}</p><p className="mt-1 text-sm">Native push-enabled devices · total</p></div></CardContent></Card>
    </div>
    <p className="text-xs text-muted-foreground">{d.range.comparisonLabel}. Meta reports refresh at most every 15 minutes. Webinar and other-lead counts are separate; an email can appear in both if it submitted both types of form.</p>
  </div>;
}
