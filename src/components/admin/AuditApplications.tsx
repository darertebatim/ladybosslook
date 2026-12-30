import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Download, RefreshCw } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { csvCell } from '@/lib/csvSafe';
import { AUDIT2027_SOURCE, AUDIT_QUESTIONS, AUDIT_QUESTION_KEYS, auditOptionLabel, type AuditQuestionKey } from '@/lib/audit2027';

import { SPECIAL_SOURCE } from '@/lib/specialApplication';

interface Row {
  id: string;
  source: string;
  phone: string | null;
  email: string;
  name: string | null;
  submitted_at: string;
  meta: (Partial<Record<AuditQuestionKey, string>> & { business?: string; mainQuestion?: string; sms_consent?: boolean }) | null;
}

/** Lead Center tab for /l/audit2027: one row per application, with the stage answers for picking who gets a session. */
export function AuditApplications() {
  const [search, setSearch] = useState('');
  const [filters, setFilters] = useState<Partial<Record<AuditQuestionKey, string>>>({});

  const { data: rows, isLoading, isError, refetch, isFetching } = useQuery({
    queryKey: ['audit2027-applications'],
    queryFn: async () => {
      const { data, error } = await (supabase as any)
        .from('form_submissions')
        .select('id, email, name, phone, source, submitted_at, meta')
        .in('source', [AUDIT2027_SOURCE, SPECIAL_SOURCE])
        .order('submitted_at', { ascending: false })
        .limit(1000);
      if (error) throw error;
      return (data || []) as Row[];
    },
  });

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (rows || []).filter((r) => {
      for (const key of AUDIT_QUESTION_KEYS) {
        if (filters[key] && r.meta?.[key] !== filters[key]) return false;
      }
      if (!q) return true;
      return [r.email, r.name, r.meta?.business, r.meta?.mainQuestion].some((v) => (v || '').toLowerCase().includes(q));
    });
  }, [rows, search, filters]);

  const uniqueEmails = useMemo(() => new Set((rows || []).map((r) => r.email.toLowerCase())).size, [rows]);

  const exportCsv = () => {
    const header = ['email', 'name', 'business', ...AUDIT_QUESTION_KEYS, 'main_question', 'source', 'phone', 'sms_consent', 'submitted_at'].join(',') + '\n';
    const body = filtered
      .map((r) =>
        [
          r.email,
          r.name || '',
          r.meta?.business || '',
          ...AUDIT_QUESTION_KEYS.map((k) => auditOptionLabel(k, r.meta?.[k])),
          r.meta?.mainQuestion || '',
          r.source, r.phone || '', r.meta?.sms_consent === true ? 'Yes' : 'No',
          r.submitted_at,
        ]
          .map(csvCell)
          .join(','),
      )
      .join('\n');
    const url = URL.createObjectURL(new Blob(['\ufeff' + header + body], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = 'audit2027-applications.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3">
        <CardTitle className="flex items-center gap-2">
          Audit 2027 applications
          <Badge variant="secondary">{uniqueEmails} people</Badge>
          {filtered.length !== (rows?.length ?? 0) && <Badge variant="outline">{filtered.length} shown</Badge>}
        </CardTitle>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={() => refetch()} disabled={isFetching}>
            <RefreshCw className={`mr-1 h-4 w-4 ${isFetching ? 'animate-spin' : ''}`} /> Refresh
          </Button>
          <Button variant="outline" size="sm" onClick={exportCsv} disabled={!filtered.length}>
            <Download className="mr-1 h-4 w-4" /> CSV
          </Button>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex flex-wrap gap-2">
          <Input placeholder="Search name, email, business, question…" value={search} onChange={(e) => setSearch(e.target.value)} className="max-w-xs" />
          {AUDIT_QUESTION_KEYS.map((key) => (
            <Select key={key} value={filters[key] ?? 'all'} onValueChange={(v) => setFilters((prev) => ({ ...prev, [key]: v === 'all' ? undefined : v }))}>
              <SelectTrigger className="w-[190px]" aria-label={AUDIT_QUESTIONS[key].en}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">{AUDIT_QUESTIONS[key].en}: all</SelectItem>
                {AUDIT_QUESTIONS[key].options.map((o) => (
                  <SelectItem key={o.value} value={o.value}>{o.en}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          ))}
        </div>

        {isLoading ? (
          <p className="text-sm text-muted-foreground">Loading…</p>
        ) : isError ? (
          <p className="text-sm text-destructive">Could not load applications.</p>
        ) : !filtered.length ? (
          <p className="text-sm text-muted-foreground">No applications yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Applicant</TableHead>
                  <TableHead>Business</TableHead>
                  <TableHead>Years</TableHead>
                  <TableHead>Team</TableHead>
                  <TableHead>Revenue</TableHead>
                  <TableHead>Clients from</TableHead>
                  <TableHead className="min-w-[260px]">Main question</TableHead>
                  <TableHead>Applied</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.map((r) => (
                  <TableRow key={r.id}>
                    <TableCell>
                      <div className="font-medium">{r.name || '—'}</div>
                      <div className="text-xs text-muted-foreground">{r.email}</div>
                      {r.source === SPECIAL_SOURCE && <Badge variant="secondary">Special page</Badge>}
                      {r.source === SPECIAL_SOURCE && <div className="mt-1 text-xs">{r.phone || 'No phone'} · SMS: {r.meta?.sms_consent === true ? 'Opted in' : 'Not opted in'}</div>}
                    </TableCell>
                    <TableCell dir="auto">{r.meta?.business || '—'}</TableCell>
                    {AUDIT_QUESTION_KEYS.map((k) => (
                      <TableCell key={k} className="whitespace-nowrap">{auditOptionLabel(k, r.meta?.[k]) || '—'}</TableCell>
                    ))}
                    <TableCell dir="auto" className="whitespace-pre-wrap text-sm">{r.meta?.mainQuestion || '—'}</TableCell>
                    <TableCell className="whitespace-nowrap text-xs text-muted-foreground">{new Date(r.submitted_at).toLocaleString()}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
