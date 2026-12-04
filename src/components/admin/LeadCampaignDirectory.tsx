import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Copy, ExternalLink, Link2, Mail, Target } from 'lucide-react';
import { toast } from 'sonner';
import { Switch } from '@/components/ui/switch';
import { LEAD_CAMPAIGNS, ALL_LEAD_SOURCES } from '@/lib/leadCampaigns';
import { calculateCampaignRoundMetrics, type MetricCalendarClick, type MetricVideoWatch } from '@/lib/campaignRoundMetrics';
import {
  useInactiveLeadCampaigns,
  useSetLeadCampaignActive,
  useWaitlistLeadCampaigns,
  useSetLeadCampaignWaitlist,
  useSlotChoiceLeadCampaigns,
  useSetLeadCampaignSlotChoice,
} from '@/hooks/useLeadCampaignStatus';

interface SubRow {
  email: string | null;
  source: string | null;
  submitted_at: string | null;
  round_id: string | null;
}

interface RoundRow {
  id: string;
  program_slug: string | null;
  round_name: string | null;
  round_number: number | null;
  first_session_date: string | null;
  first_session_duration: number | null;
  status: string | null;
}

function origin() {
  return 'https://ladybosslook.com';
}

export function LeadCampaignDirectory({ onlyKey }: { onlyKey?: string } = {}) {
  const { data: submissions, isLoading, isError: submissionsError } = useQuery({
    queryKey: ['lead-center-submissions'],
    staleTime: 60_000,
    queryFn: async () => {
      const all: SubRow[] = [];
      let from = 0;
      while (true) {
        const { data, error } = await supabase
          .from('form_submissions')
          .select('email, source, submitted_at, round_id')
          .in('source', [...ALL_LEAD_SOURCES, 'igads_gifts'])
          .order('id')
          .range(from, from + 999);
        if (error) throw error;
        all.push(...((data as SubRow[]) || []));
        if (!data || data.length < 1000) break;
        from += 1000;
      }
      return all;
    },
  });

  const { data: lockedRounds } = useQuery({
    queryKey: ['lead-center-locked-rounds'],
    queryFn: async () => {
      const { data } = await (supabase.from('webinar_round_routing').select('program_slug, locked_round_number') as any);
      const map: Record<string, number> = {};
      for (const r of (data || []) as any[]) if (r.locked_round_number != null) map[r.program_slug] = r.locked_round_number;
      return map;
    },
  });

  const { data: rounds, isLoading: roundsLoading, isError: roundsError } = useQuery({
    queryKey: ['lead-center-rounds'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('program_rounds')
        .select('id, program_slug, round_name, round_number, first_session_date, first_session_duration, status')
        .order('first_session_date', { ascending: true });
      if (error) throw error;
      return (data as RoundRow[]) || [];
    },
  });

  const { data: calendarClicks, isLoading: calendarLoading, isError: calendarError } = useQuery({
    queryKey: ['lead-center-round-calendar-clicks'],
    staleTime: 60_000,
    queryFn: async () => {
      const all: MetricCalendarClick[] = [];
      for (let from = 0; ; from += 1000) {
        const { data, error } = await supabase.from('webinar_calendar_clicks')
          .select('id, email, page, round_id, created_at, calendar').neq('page', 'email:test')
          .order('id').range(from, from + 999);
        if (error) throw error;
        all.push(...(data || []));
        if (!data || data.length < 1000) break;
      }
      return all;
    },
  });

  const { data: videoWatches } = useQuery({
    queryKey: ['lead-center-thankyou-video-watches'],
    staleTime: 60_000,
    queryFn: async () => {
      const paths = Array.from(new Set(LEAD_CAMPAIGNS.map((c) => c.thankYouPath).filter(Boolean))) as string[];
      const all: MetricVideoWatch[] = [];
      for (let from = 0; ; from += 1000) {
        const { data, error } = await (supabase.from as any)('video_watch_sessions')
          .select('email, page_path, created_at, seconds_watched').in('page_path', paths).not('email', 'is', null)
          .gt('seconds_watched', 0).order('created_at').range(from, from + 999);
        if (error) throw error;
        all.push(...(data || []));
        if (!data || data.length < 1000) break;
      }
      return all;
    },
  });

  const roundMetrics = useMemo(() => calculateCampaignRoundMetrics(
    LEAD_CAMPAIGNS, rounds || [], submissions || [], calendarClicks || [], videoWatches || [],
  ), [rounds, submissions, calendarClicks, videoWatches]);
  const metricsLoading = isLoading || roundsLoading || calendarLoading;
  const metricsError = submissionsError || roundsError || calendarError;

  const copy = (text: string) => {
    navigator.clipboard.writeText(text);
    toast.success('Copied');
  };

  const { inactive } = useInactiveLeadCampaigns();
  const setActive = useSetLeadCampaignActive();

  const toggle = (key: string, active: boolean) => {
    const next = active ? inactive.filter((k) => k !== key) : [...inactive, key];
    setActive.mutate(
      { keys: next },
      { onSuccess: () => toast.success(active ? 'Campaign activated' : 'Campaign deactivated') }
    );
  };

  const { waitlist } = useWaitlistLeadCampaigns();
  const setWaitlist = useSetLeadCampaignWaitlist();

  const { slotChoice } = useSlotChoiceLeadCampaigns();
  const setSlotChoice = useSetLeadCampaignSlotChoice();

  const toggleSlotChoice = (key: string, on: boolean) => {
    const next = on ? [...slotChoice, key] : slotChoice.filter((k) => k !== key);
    setSlotChoice.mutate(
      { keys: next },
      { onSuccess: () => toast.success(on ? 'Visitors pick their session' : 'Timezone routing') }
    );
  };

  const toggleWaitlist = (key: string, on: boolean) => {
    const next = on ? [...waitlist, key] : waitlist.filter((k) => k !== key);
    setWaitlist.mutate(
      { keys: next },
      { onSuccess: () => toast.success(on ? 'Waitlist mode on' : 'Waitlist mode off') }
    );
  };

  const cards = useMemo(() => {
    const now = Date.now();
    const week = now - 7 * 24 * 60 * 60 * 1000;
    return LEAD_CAMPAIGNS.map((c) => {
      const regs = (submissions || []).filter((s) => s.source === c.regSource);
      const uniq = new Set(
        regs.map((r) => (r.email || '').toLowerCase().trim()).filter(Boolean)
      );
      const last7 = new Set(
        regs
          .filter((r) => r.submitted_at && new Date(r.submitted_at).getTime() >= week)
          .map((r) => (r.email || '').toLowerCase().trim())
          .filter(Boolean)
      );
      const extras = (submissions || []).filter((s) =>
        c.extraSources.includes(s.source || '')
      ).length;
      // Only list rounds that belong to this campaign: its locked round, or
      // rounds where this campaign actually has sign-ups. Avoids showing the
      // same shared program rounds under every campaign card.
      const routingSlug = c.key === 'aliagads' ? 'aliagads' : c.programSlug;
      const locked = lockedRounds?.[routingSlug];
      const programRounds = (rounds || []).filter(
        (r) =>
          r.program_slug === c.programSlug &&
          (r.round_number === locked || (roundMetrics[`${c.key}:${r.id}`]?.signups ?? 0) > 0),
      );
      const nextRound = programRounds.find(
        (r) =>
          r.status === 'active' &&
          r.first_session_date &&
          new Date(r.first_session_date).getTime() > now
      );
      return { c, total: uniq.size, last7: last7.size, extras, programRounds, nextRound };
    });
  }, [submissions, rounds, lockedRounds, roundMetrics]);

  return (
    <div className="space-y-6">
      {isLoading && <p className="text-sm text-muted-foreground">Loading campaigns…</p>}
      {metricsError && <p role="alert" className="text-sm text-destructive">Round counts could not be loaded. Please try again.</p>}
      {[...cards]
        .filter((card) => !onlyKey || card.c.key === onlyKey)
        .sort((a, b) => Number(inactive.includes(a.c.key)) - Number(inactive.includes(b.c.key)))
        .map(({ c, total, last7, extras, programRounds, nextRound }) => {
        const landing = `${origin()}${c.landingPath}`;
        const thankyou = `${origin()}${c.thankYouPath}`;
        const isActive = !inactive.includes(c.key);
        return (
          <Card key={c.key} className={isActive ? undefined : 'opacity-60'}>
            <CardHeader className="pb-3">
              <div className="flex flex-wrap items-center gap-3">
                <CardTitle className="text-lg">{c.label}</CardTitle>
                {c.labelFa && (
                  <span className="text-sm text-muted-foreground" dir="rtl">
                    {c.labelFa}
                  </span>
                )}
                <Badge variant="secondary">{total} leads</Badge>
                <Badge variant="outline">{last7} last 7d</Badge>
                {extras > 0 && <Badge variant="outline">{extras} extra sources</Badge>}
                <div className="ml-auto flex items-center gap-4">
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-muted-foreground">
                      {waitlist.includes(c.key) ? 'Waitlist mode' : 'Waitlist off'}
                    </span>
                    <Switch
                      checked={waitlist.includes(c.key)}
                      disabled={setWaitlist.isPending}
                      onCheckedChange={(v) => toggleWaitlist(c.key, v)}
                    />
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-xs text-muted-foreground">
                    {isActive ? 'Active' : 'Hidden'}
                  </span>
                  <Switch
                    checked={isActive}
                    disabled={setActive.isPending}
                    onCheckedChange={(v) => toggle(c.key, v)}
                  />
                </div>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid gap-2 md:grid-cols-2">
                {[
                  { label: 'Landing page', url: landing },
                  { label: 'Thank-you page', url: thankyou },
                ].map((l) => (
                  <div
                    key={l.label}
                    className="flex items-center gap-2 rounded-md border p-2 text-sm"
                  >
                    <Link2 className="h-4 w-4 shrink-0 text-muted-foreground" />
                    <div className="min-w-0 flex-1">
                      <p className="text-xs text-muted-foreground">{l.label}</p>
                      <p className="truncate font-mono text-xs">{l.url}</p>
                    </div>
                    <Button size="icon" variant="ghost" onClick={() => copy(l.url)}>
                      <Copy className="h-4 w-4" />
                    </Button>
                    <Button size="icon" variant="ghost" asChild>
                      <a href={l.url} target="_blank" rel="noreferrer">
                        <ExternalLink className="h-4 w-4" />
                      </a>
                    </Button>
                  </div>
                ))}
              </div>

              <div className="flex flex-wrap gap-2 text-xs">
                <Badge variant="outline" className="gap-1">
                  <Target className="h-3 w-3" /> Meta event: {c.metaEvent}
                </Badge>
                <Badge variant="outline">Standard: Lead</Badge>
                {c.confirmationFunction && (
                  <Badge variant="outline" className="gap-1">
                    <Mail className="h-3 w-3" /> {c.confirmationFunction}
                  </Badge>
                )}
                <Badge variant="outline">source: {c.regSource}</Badge>
                {c.extraSources.map((s) => (
                  <Badge key={s} variant="outline">
                    {s}
                  </Badge>
                ))}
                {c.emailOnly && <Badge variant="outline">email only</Badge>}
              </div>

              <div className="rounded-md border p-3 text-sm">
                <p className="mb-2 text-xs font-medium uppercase text-muted-foreground">
                  Rounds ({programRounds.length})
                </p>
                {programRounds.length === 0 && (
                  <p className="text-muted-foreground">No rounds configured.</p>
                )}
                <div className="space-y-1">
                  {programRounds.map((r) => {
                    const pinned = `${landing}?round=${r.round_number ?? r.id}`;
                    const isNext = nextRound?.id === r.id;
                    const metrics = roundMetrics[`${c.key}:${r.id}`];
                    const counts = [
                      { label: 'Sign-ups', value: metrics?.signups, title: 'Unique registered emails for this campaign and round' },
                      { label: 'Watched video', value: metrics?.video, title: 'Unique registered emails that played the thank-you page video' },
                      { label: 'WhatsApp taps', value: metrics?.whatsapp, title: 'Unique emails that tapped the WhatsApp/support message button on the thank-you page. Sending is not confirmed.' },
                      { label: 'Calendar adds', value: metrics?.calendar, title: 'Unique emails that tapped a calendar link; anonymous taps count separately. Saving is not confirmed.' },
                      { label: 'Live attendees', value: metrics?.attendees, title: 'Unique gift signups during the live session, matched by email to this campaign. Not total viewers.' },
                    ];
                    return (
                      <div key={r.id} className="flex flex-wrap items-center gap-2 border-b py-2 last:border-0">
                        <span className="font-medium">
                          {r.round_name || `Round ${r.round_number ?? '?'}`}
                        </span>
                        <span className="text-muted-foreground">
                          {r.first_session_date
                            ? new Date(r.first_session_date).toLocaleString('en-US', {
                                month: 'short',
                                day: 'numeric',
                                hour: 'numeric',
                                minute: '2-digit',
                              })
                            : '—'}
                        </span>
                        {isNext && <Badge className="h-5">next</Badge>}
                        {r.status !== 'active' && (
                          <Badge variant="outline" className="h-5">
                            {r.status}
                          </Badge>
                        )}
                        <div className="ml-auto grid grid-cols-3 gap-3 text-center" aria-label={`${r.round_name || 'Round'} counts`}>
                          {counts.map(({ label, value, title }) => (
                            <div key={label} title={title} className="min-w-[64px]">
                              <span className="block font-semibold tabular-nums">{metricsLoading ? '…' : metricsError ? '—' : (value ?? 0).toLocaleString()}</span>
                              <span className="block text-[10px] text-muted-foreground">{label}</span>
                            </div>
                          ))}
                        </div>
                        <Button
                          size="sm"
                          variant="ghost"
                          className="h-6 px-2 text-xs"
                          onClick={() => copy(pinned)}
                        >
                          <Copy className="mr-1 h-3 w-3" /> pinned link
                        </Button>
                      </div>
                    );
                  })}
                </div>
              </div>
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
}
