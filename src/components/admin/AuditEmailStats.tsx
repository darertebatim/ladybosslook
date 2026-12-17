import { useQuery } from '@tanstack/react-query';
import { Loader2, RefreshCw } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { AUDIT2027_SOURCE } from '@/lib/audit2027';
import {
  AUDIT_OFFER_VERSIONS,
  summarizeAuditEmailStatsByVersion,
  type AuditApplicationEvent,
  type AuditEmailEvent,
  type AuditEmailStats as Stats,
} from '@/lib/auditEmailStats';

const CAMPAIGNS = AUDIT_OFFER_VERSIONS.map((version) => version.campaign);

async function fetchEvents(): Promise<AuditEmailEvent[]> {
  const all: AuditEmailEvent[] = [];
  for (let page = 0; page < 30; page++) {
    const { data, error } = await supabase
      .from('email_delivery_events')
      .select('event_type, recipient, occurred_at, tags')
      .in('tags->>campaign', CAMPAIGNS)
      .order('occurred_at', { ascending: false })
      .order('id')
      .range(page * 1000, page * 1000 + 999);
    if (error) throw error;
    all.push(...(data || []).map((row) => ({
      event_type: row.event_type,
      recipient: row.recipient,
      occurred_at: row.occurred_at,
      campaign: (row.tags as { campaign?: string } | null)?.campaign ?? null,
    })));
    if (!data || data.length < 1000) break;
  }
  return all;
}

async function fetchApplications(): Promise<AuditApplicationEvent[]> {
  const all: AuditApplicationEvent[] = [];
  for (let page = 0; page < 30; page++) {
    const { data, error } = await supabase
      .from('form_submissions')
      .select('email, submitted_at')
      .eq('source', AUDIT2027_SOURCE)
      .order('submitted_at', { ascending: false })
      .range(page * 1000, page * 1000 + 999);
    if (error) throw error;
    all.push(...((data || []) as AuditApplicationEvent[]));
    if (!data || data.length < 1000) break;
  }
  return all;
}

const rate = (value: number, total: number) => total ? `${Math.round((value / total) * 100)}%` : '—';

const cards = (data: Stats | undefined) => [
  { key: 'sent', label: 'Sent', value: data?.sent ?? 0, note: 'Accepted by Resend' },
  { key: 'delivered', label: 'Delivered', value: data?.delivered ?? 0, note: `${rate(data?.delivered ?? 0, data?.sent ?? 0)} of sent` },
  { key: 'opened', label: 'Opened', value: data?.opened ?? 0, note: `${rate(data?.opened ?? 0, data?.delivered ?? 0)} of delivered` },
  { key: 'clicked', label: 'Clicked', value: data?.clicked ?? 0, note: `${rate(data?.clicked ?? 0, data?.delivered ?? 0)} of delivered · ${rate(data?.clicked ?? 0, data?.opened ?? 0)} of opened` },
  { key: 'applications', label: 'Filled up', value: data?.applications ?? 0, note: `${rate(data?.applications ?? 0, data?.sent ?? 0)} of sent` },
];

/** All-time conversion funnel per offer email version sent from this Lead Center tab. */
export function AuditEmailStats() {
  const { data, isLoading, isError, error, refetch, isFetching } = useQuery({
    queryKey: ['audit-offer-email-stats'],
    queryFn: async () => {
      const [events, applications] = await Promise.all([fetchEvents(), fetchApplications()]);
      return summarizeAuditEmailStatsByVersion(events, applications);
    },
    staleTime: 0,
  });

  return (
    <Card>
      <CardHeader className="flex flex-row items-start justify-between gap-4">
        <div>
          <CardTitle className="flex flex-wrap items-center gap-2">
            Audit 2027 email stats <Badge variant="secondary">All time</Badge>
          </CardTitle>
          <p className="mt-1 text-sm text-muted-foreground">
            Unique recipients, one row per email version. Filled up counts applications submitted after receiving that version; someone who got both counts for the last one before applying.
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={() => refetch()} disabled={isFetching}>
          <RefreshCw className={`mr-1 h-4 w-4 ${isFetching ? 'animate-spin' : ''}`} /> Refresh
        </Button>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <div className="flex items-center gap-2 py-6 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" /> Loading email stats…
          </div>
        ) : isError ? (
          <p className="text-sm text-destructive">Could not load email stats. {(error as Error)?.message}</p>
        ) : (
          <div className="space-y-5">
            {AUDIT_OFFER_VERSIONS.map((version) => (
              <section key={version.key} aria-label={version.label} className="space-y-2">
                <h3 className="text-sm font-semibold">{version.label}</h3>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
                  {cards(data?.[version.key]).map((stat) => (
                    <div key={stat.key} className="rounded-lg border p-3">
                      <p className="text-xs text-muted-foreground">{stat.label}</p>
                      <p className="text-2xl font-bold tabular-nums" data-testid={`audit-email-stat-${version.key}-${stat.key}`}>
                        {stat.value}
                      </p>
                      <p className="mt-1 text-xs text-muted-foreground">{stat.note}</p>
                    </div>
                  ))}
                </div>
              </section>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
