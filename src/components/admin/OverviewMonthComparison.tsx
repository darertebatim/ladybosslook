import { ArrowLeftRight, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import type { useAdminMonthComparison } from '@/hooks/useAdminOverview';
import { comparisonDiff } from '@/lib/adminOverview';

const number = (value: number) => value.toLocaleString('en-US');
const money = (value: number, currency = 'USD') => new Intl.NumberFormat('en-US', { style: 'currency', currency, maximumFractionDigits: 0 }).format(value);

type Comparison = ReturnType<typeof useAdminMonthComparison>;
export type CompareMode = 'months' | 'dates';
type Props = {
  mode: CompareMode;
  onModeChange: (mode: CompareMode) => void;
  months: { value: string; label: string }[];
  firstMonth: string;
  secondMonth: string;
  onFirstMonthChange: (value: string) => void;
  onSecondMonthChange: (value: string) => void;
  fromA: string;
  toA: string;
  fromB: string;
  toB: string;
  onCustomDateChange: (key: 'fromA' | 'toA' | 'fromB' | 'toB', value: string) => void;
  onClose: () => void;
  comparison: Comparison;
};

export function OverviewMonthComparison({
  mode, onModeChange, months, firstMonth, secondMonth, onFirstMonthChange, onSecondMonthChange,
  fromA, toA, fromB, toB, onCustomDateChange, onClose, comparison,
}: Props) {
  const first = comparison.firstMetrics;
  const second = comparison.secondMetrics;
  const loading = comparison.isLoading;
  const value = (text: string) => loading ? '…' : text;
  const tone = (direction: 'up' | 'down' | 'flat', neutral = false) => {
    if (neutral || direction === 'flat') return 'text-muted-foreground';
    return direction === 'up' ? 'text-success' : 'text-destructive';
  };
  const rows: { label: string; first: string; firstSub?: string; second: string; secondSub?: string; diff: ReturnType<typeof comparisonDiff>; neutral?: boolean }[] = [
    ...(comparison.canReadOrders ? [{
      label: 'Revenue & payments',
      first: money(first.revenue),
      firstSub: `${number(first.payments)} ${first.payments === 1 ? 'payment' : 'payments'}`,
      second: money(second.revenue),
      secondSub: `${number(second.payments)} ${second.payments === 1 ? 'payment' : 'payments'}`,
      diff: comparisonDiff(second.revenue, first.revenue, n => money(n)),
    }] : []),
    ...(comparison.canPayments ? [
      { label: 'Meta Ad Spend', first: money(first.metaSpend, first.currency), second: money(second.metaSpend, second.currency), diff: comparisonDiff(second.metaSpend, first.metaSpend, n => money(n, second.currency)), neutral: true },
      { label: 'Meta Leads', first: number(first.metaLeads), second: number(second.metaLeads), diff: comparisonDiff(second.metaLeads, first.metaLeads, number) },
    ] : []),
    ...(comparison.isAdmin ? [
      { label: 'Webinar signups', first: number(first.webinar), second: number(second.webinar), diff: comparisonDiff(second.webinar, first.webinar, number) },
      { label: 'Other leads', first: number(first.other), second: number(second.other), diff: comparisonDiff(second.other, first.other, number) },
      { label: 'Acquisition enrollments', first: number(first.acquisition), second: number(second.acquisition), diff: comparisonDiff(second.acquisition, first.acquisition, number) },
    ] : []),
    ...(comparison.canSupport ? [{ label: 'New Rilo accounts', first: number(first.accounts), second: number(second.accounts), diff: comparisonDiff(second.accounts, first.accounts, number) }] : []),
  ];
  const invalidRange = !comparison.first || !comparison.second;
  const hasMtd = !!(comparison.first?.isMonthToDate || comparison.second?.isMonthToDate);
  return <Card className="min-w-0 overflow-hidden">
    <CardHeader className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <CardTitle className="flex items-center gap-2 text-lg"><ArrowLeftRight className="h-5 w-5 text-primary" />Compare periods</CardTitle>
          <p className="mt-1 text-xs text-muted-foreground">Second period compared with the first period.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" variant={mode === 'months' ? 'default' : 'outline'} aria-pressed={mode === 'months'} onClick={() => onModeChange('months')}>Months</Button>
          <Button size="sm" variant={mode === 'dates' ? 'default' : 'outline'} aria-pressed={mode === 'dates'} onClick={() => onModeChange('dates')}>Custom dates</Button>
          <Button size="icon" variant="ghost" aria-label="Close comparison" onClick={onClose}><X className="h-4 w-4" /></Button>
        </div>
      </div>
      {mode === 'months' ? (
        <div className="grid gap-3 sm:grid-cols-2">
          <div><p className="mb-2 text-xs font-medium">First month</p><Select value={firstMonth} onValueChange={onFirstMonthChange}><SelectTrigger aria-label="First month"><SelectValue /></SelectTrigger><SelectContent>{months.map(month => <SelectItem key={month.value} value={month.value}>{month.label}</SelectItem>)}</SelectContent></Select></div>
          <div><p className="mb-2 text-xs font-medium">Second month</p><Select value={secondMonth} onValueChange={onSecondMonthChange}><SelectTrigger aria-label="Second month"><SelectValue /></SelectTrigger><SelectContent>{months.map(month => <SelectItem key={month.value} value={month.value}>{month.label}</SelectItem>)}</SelectContent></Select></div>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <p className="text-xs font-medium">First period</p>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <Input className="min-w-0" type="date" aria-label="First period start" value={fromA} onChange={e => onCustomDateChange('fromA', e.target.value)} />
              <Input className="min-w-0" type="date" aria-label="First period end" value={toA} onChange={e => onCustomDateChange('toA', e.target.value)} />
            </div>
          </div>
          <div className="space-y-2">
            <p className="text-xs font-medium">Second period</p>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <Input className="min-w-0" type="date" aria-label="Second period start" value={fromB} onChange={e => onCustomDateChange('fromB', e.target.value)} />
              <Input className="min-w-0" type="date" aria-label="Second period end" value={toB} onChange={e => onCustomDateChange('toB', e.target.value)} />
            </div>
          </div>
        </div>
      )}
    </CardHeader>
    <CardContent>
      {invalidRange ? (
        <p className="text-sm text-muted-foreground">Choose valid start and end dates (start on or before end).</p>
      ) : !comparison.valid ? (
        <p className="text-sm text-muted-foreground">Choose two different periods to compare.</p>
      ) : <>
        {comparison.isError && <p role="alert" className="mb-3 text-sm text-destructive">Some comparison data is unavailable. Try Refresh.</p>}
        <div className="overflow-x-auto">
          <table className="w-full min-w-[520px] text-sm">
            <thead>
              <tr className="border-b text-left text-xs text-muted-foreground">
                <th className="pb-3 font-medium">Metric</th>
                <th className="pb-3 text-right font-medium"><div>{comparison.first.label}</div>{comparison.first.sublabel && <div className="font-normal">{comparison.first.sublabel}</div>}</th>
                <th className="pb-3 text-right font-medium"><div>{comparison.second.label}</div>{comparison.second.sublabel && <div className="font-normal">{comparison.second.sublabel}</div>}</th>
                <th className="pb-3 text-right font-medium">Change</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(row => (
                <tr key={row.label} className="border-b last:border-0">
                  <th className="py-3 text-left font-medium">{row.label}</th>
                  <td className="py-3 text-right tabular-nums"><div>{value(row.first)}</div>{row.firstSub && !loading && <div className="text-xs text-muted-foreground">{row.firstSub}</div>}</td>
                  <td className="py-3 text-right tabular-nums"><div>{value(row.second)}</div>{row.secondSub && !loading && <div className="text-xs text-muted-foreground">{row.secondSub}</div>}</td>
                  <td className={`py-3 text-right tabular-nums ${loading ? 'text-muted-foreground' : tone(row.diff.direction, row.neutral)}`}>
                    <div className="text-xs font-medium">{value(row.diff.raw)}</div>
                    {!loading && <div className="text-xs">{row.diff.percent}</div>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {(first.missing > 0 || second.missing > 0) && <p className="mt-3 text-xs text-muted-foreground">Revenue excludes payments awaiting USD conversion.</p>}
        <p className="mt-3 text-xs text-muted-foreground">{hasMtd ? 'Current month is month-to-date. ' : ''}Dates use your local calendar. Meta numbers are Meta-reported totals.</p>
      </>}
    </CardContent>
  </Card>;
}
