import { ArrowLeftRight } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import type { useAdminMonthComparison } from '@/hooks/useAdminOverview';
import { monthLabel } from '@/lib/adminOverview';

const number = (value: number) => value.toLocaleString('en-US');
const money = (value: number, currency = 'USD') => new Intl.NumberFormat('en-US', { style: 'currency', currency, maximumFractionDigits: 0 }).format(value);
const change = (current: number, previous: number) => {
  if (!previous) return current ? 'New in second month' : 'No change';
  const percent = ((current - previous) / previous) * 100;
  return `${percent > 0 ? '+' : ''}${percent.toFixed(1)}% vs first month`;
};

type Comparison = ReturnType<typeof useAdminMonthComparison>;
type Props = {
  months: { value: string; label: string }[];
  firstMonth: string;
  secondMonth: string;
  onFirstMonthChange: (value: string) => void;
  onSecondMonthChange: (value: string) => void;
  comparison: Comparison;
};

export function OverviewMonthComparison({ months, firstMonth, secondMonth, onFirstMonthChange, onSecondMonthChange, comparison }: Props) {
  const first = comparison.firstMetrics;
  const second = comparison.secondMetrics;
  const loading = comparison.isLoading;
  const value = (text: string) => loading ? '…' : text;
  const rows = [
    ...(comparison.canReadOrders ? [{ label: 'Revenue & payments', first: money(first.revenue), second: money(second.revenue), change: change(second.revenue, first.revenue) }] : []),
    ...(comparison.canPayments ? [
      { label: 'Meta Ad Spend', first: money(first.metaSpend, first.currency), second: money(second.metaSpend, second.currency), change: change(second.metaSpend, first.metaSpend) },
      { label: 'Meta Leads', first: number(first.metaLeads), second: number(second.metaLeads), change: change(second.metaLeads, first.metaLeads) },
    ] : []),
    ...(comparison.isAdmin ? [
      { label: 'Webinar signups', first: number(first.webinar), second: number(second.webinar), change: change(second.webinar, first.webinar) },
      { label: 'Other leads', first: number(first.other), second: number(second.other), change: change(second.other, first.other) },
      { label: 'Acquisition enrollments', first: number(first.acquisition), second: number(second.acquisition), change: change(second.acquisition, first.acquisition) },
    ] : []),
    ...(comparison.canSupport ? [{ label: 'New Rilo accounts', first: number(first.accounts), second: number(second.accounts), change: change(second.accounts, first.accounts) }] : []),
  ];
  return <Card>
    <CardHeader className="space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div><CardTitle className="flex items-center gap-2 text-lg"><ArrowLeftRight className="h-5 w-5 text-primary" />Compare months</CardTitle><p className="mt-1 text-xs text-muted-foreground">Second month compared with the first month.</p></div>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div><p className="mb-2 text-xs font-medium">First month</p><Select value={firstMonth} onValueChange={onFirstMonthChange}><SelectTrigger aria-label="First month"><SelectValue /></SelectTrigger><SelectContent>{months.map(month => <SelectItem key={month.value} value={month.value}>{month.label}</SelectItem>)}</SelectContent></Select></div>
        <div><p className="mb-2 text-xs font-medium">Second month</p><Select value={secondMonth} onValueChange={onSecondMonthChange}><SelectTrigger aria-label="Second month"><SelectValue /></SelectTrigger><SelectContent>{months.map(month => <SelectItem key={month.value} value={month.value}>{month.label}</SelectItem>)}</SelectContent></Select></div>
      </div>
    </CardHeader>
    <CardContent>
      {!comparison.valid ? <p className="text-sm text-muted-foreground">Choose two different months to compare.</p> : <>
        {comparison.isError && <p role="alert" className="mb-3 text-sm text-destructive">Some comparison data is unavailable. Try Refresh.</p>}
        <div className="overflow-x-auto">
          <table className="w-full min-w-[520px] text-sm">
            <thead><tr className="border-b text-left text-xs text-muted-foreground"><th className="pb-3 font-medium">Metric</th><th className="pb-3 text-right font-medium">{monthLabel(comparison.first.key)}</th><th className="pb-3 text-right font-medium">{monthLabel(comparison.second.key)}</th><th className="pb-3 text-right font-medium">Change</th></tr></thead>
            <tbody>{rows.map(row => <tr key={row.label} className="border-b last:border-0"><th className="py-3 text-left font-medium">{row.label}</th><td className="py-3 text-right tabular-nums">{value(row.first)}</td><td className="py-3 text-right tabular-nums">{value(row.second)}</td><td className="py-3 text-right text-xs">{value(row.change)}</td></tr>)}</tbody>
          </table>
        </div>
        {(first.missing > 0 || second.missing > 0) && <p className="mt-3 text-xs text-muted-foreground">Revenue excludes payments awaiting USD conversion.</p>}
        <p className="mt-3 text-xs text-muted-foreground">Months use your local calendar. Meta numbers are Meta-reported totals.</p>
      </>}
    </CardContent>
  </Card>;
}
