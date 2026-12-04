import { useMemo, useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { RefreshCw, Users, Clock, Globe, Save } from 'lucide-react';
import { useSlotChoiceLeadCampaigns, useSetLeadCampaignSlotChoice, usePickRoundsLeadCampaigns, useSetPickRounds } from '@/hooks/useLeadCampaignStatus';
import { Checkbox } from '@/components/ui/checkbox';
import { toast } from 'sonner';
import { timezonesForRoundNumber, getWebinarRoundRouting, WebinarRoundRouting } from '@/lib/webinarRounds';

interface RoundRow {
  id: string;
  round_number: number | null;
  round_name: string | null;
  first_session_date: string | null;
  status: string | null;
  google_meet_link: string | null;
}

interface Props {
  programSlug: string;
  /** Separate routing record key (defaults to programSlug). */
  routingKey?: string;
  sources: string[];
  /** Lead campaign key (used for the "visitor picks" mode). */
  campaignKey?: string;
}

type Mode = 'single' | 'timezone' | 'pick';

const tzLabel = (tz: string) => tz.replace('America/', '').replace(/_/g, ' ');

export function WebinarRoundBreakdown({ programSlug, sources, routingKey, campaignKey }: Props) {
  const routingSlug = routingKey || programSlug;
  const queryClient = useQueryClient();

  const {
    data: rounds,
    refetch: refetchRounds,
    isFetching: fetchingRounds,
  } = useQuery({
    queryKey: ['round-breakdown-rounds', programSlug],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('program_rounds')
        .select('id, round_number, round_name, first_session_date, status, google_meet_link')
        .eq('program_slug', programSlug)
        .order('round_number', { ascending: true });
      if (error) throw error;
      return (data || []) as RoundRow[];
    },
  });

  const { data: signups, refetch: refetchSignups } = useQuery({
    queryKey: ['round-breakdown-signups', programSlug, sources.join(',')],
    staleTime: 0,
    queryFn: async () => {
      const all: { email: string; round_id: string | null }[] = [];
      let from = 0;
      // PostgREST caps each response at 1000 rows — page through everything.
      while (true) {
        const { data, error } = await supabase
          .from('form_submissions')
          .select('email, round_id')
          .in('source', sources)
          .order('submitted_at', { ascending: false })
          .range(from, from + 999);
        if (error) throw error;
        all.push(...((data || []) as { email: string; round_id: string | null }[]));
        if (!data || data.length < 1000) break;
        from += 1000;
      }
      return all;
    },
  });

  const { data: routing, isLoading: routingLoading } = useQuery({
    queryKey: ['webinar-round-routing', routingSlug],
    queryFn: () => getWebinarRoundRouting(routingSlug),
  });

  const [draftEast, setDraftEast] = useState<number | ''>('');
  const [draftWest, setDraftWest] = useState<number | ''>('');
  const [draftEurope, setDraftEurope] = useState<number | '' | 'none'>('');

  const activeRounds = (rounds || []).filter((r) => r.status === 'active');

  const { slotChoice } = useSlotChoiceLeadCampaigns();
  const setSlotChoice = useSetLeadCampaignSlotChoice();
  const { pickRounds } = usePickRoundsLeadCampaigns();
  const setPickRounds = useSetPickRounds();
  const savedPick = (campaignKey && pickRounds[campaignKey]) || [];
  const [draftPick, setDraftPick] = useState<number[] | null>(null);
  const pickValue = draftPick ?? savedPick;
  const pickChanged = draftPick !== null && [...draftPick].sort().join(',') !== [...savedPick].sort().join(',');
  const togglePick = (n: number) =>
    setDraftPick(pickValue.includes(n) ? pickValue.filter((x) => x !== n) : [...pickValue, n]);
  const savePick = async () => {
    if (!campaignKey) return;
    try {
      await setPickRounds.mutateAsync({ value: { ...pickRounds, [campaignKey]: pickValue } });
      setDraftPick(null);
      toast.success('Visitor-pick rounds saved');
    } catch {
      toast.error('Failed to save rounds');
    }
  };
  const currentLocked = routing?.locked_round_number ?? null;
  const savedMode: Mode =
    currentLocked !== null ? 'single' : campaignKey && slotChoice.includes(campaignKey) ? 'pick' : 'timezone';
  const [draftMode, setDraftMode] = useState<Mode | null>(null);
  const mode = draftMode ?? savedMode;
  const [draftLocked, setDraftLocked] = useState<number | ''>('');
  const lockedValue = draftLocked !== '' ? draftLocked : currentLocked ?? '';

  const saveMode = useMutation({
    mutationFn: async (next: Mode) => {
      const fallback = Number(lockedValue || routing?.east_round_number || activeRounds[0]?.round_number || 0);
      const { error } = await (supabase as any).from('webinar_round_routing').upsert(
        {
          program_slug: routingSlug,
          east_round_number: routing?.east_round_number ?? fallback,
          west_round_number: routing?.west_round_number ?? fallback,
          europe_round_number: routing?.europe_round_number ?? null,
          locked_round_number: next === 'single' ? Number(lockedValue) : null,
        },
        { onConflict: 'program_slug' },
      );
      if (error) throw error;
      if (campaignKey) {
        const has = slotChoice.includes(campaignKey);
        if (next === 'pick' && !has) await setSlotChoice.mutateAsync({ keys: [...slotChoice, campaignKey] });
        if (next !== 'pick' && has) await setSlotChoice.mutateAsync({ keys: slotChoice.filter((k) => k !== campaignKey) });
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['webinar-round-routing', routingSlug] });
      setDraftMode(null);
      setDraftLocked('');
      toast.success('Round mode saved');
    },
    onError: () => toast.error('Failed to save round mode'),
  });

  const modeChanged =
    mode !== savedMode || (mode === 'single' && lockedValue !== '' && lockedValue !== currentLocked);

  const saveRouting = useMutation({
    mutationFn: async (payload: { east: number; west: number; europe: number | null }) => {
      const { error } = await (supabase as any).from('webinar_round_routing').upsert(
        {
          program_slug: routingSlug,
          east_round_number: payload.east,
          west_round_number: payload.west,
          europe_round_number: payload.europe,
          locked_round_number: null,
        },
        { onConflict: 'program_slug' },
      );
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['webinar-round-routing', routingSlug] });
    },
  });

  const counts = useMemo(() => {
    const map = new Map<string, Set<string>>();
    for (const s of signups || []) {
      const key = s.round_id || 'none';
      const email = String(s.email || '').trim().toLowerCase();
      if (!email) continue;
      if (!map.has(key)) map.set(key, new Set());
      map.get(key)!.add(email);
    }
    return map;
  }, [signups]);

  const totalUnique = useMemo(() => {
    const set = new Set<string>();
    for (const s of signups || []) {
      const e = String(s.email || '').trim().toLowerCase();
      if (e) set.add(e);
    }
    return set.size;
  }, [signups]);

  const noRoundCount = counts.get('none')?.size || 0;

  const tzFor = (roundNumber: number | null) => timezonesForRoundNumber(roundNumber, routing);

  const currentEast = routing?.east_round_number ?? null;
  const currentWest = routing?.west_round_number ?? null;
  const currentEurope = routing?.europe_round_number ?? null;

  const eastValue = draftEast !== '' ? draftEast : currentEast ?? '';
  const westValue = draftWest !== '' ? draftWest : currentWest ?? '';
  const europeValue: number | 'none' =
    draftEurope !== '' ? draftEurope : currentEurope ?? 'none';
  const europeToSave: number | null = europeValue === 'none' ? null : Number(europeValue);

  const hasChanges =
    (draftEast !== '' && draftEast !== (currentEast ?? '')) ||
    (draftWest !== '' && draftWest !== (currentWest ?? '')) ||
    (draftEurope !== '' && europeToSave !== currentEurope);

  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <CardTitle className="text-base">Signups per round</CardTitle>
          <div className="flex items-center gap-2">
            <Badge variant="secondary">{totalUnique} unique signups</Badge>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                refetchRounds();
                refetchSignups();
              }}
              disabled={fetchingRounds}
            >
              <RefreshCw className={`h-4 w-4 ${fetchingRounds ? 'animate-spin' : ''}`} />
            </Button>
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="rounded-xl border p-4 space-y-3">
          <p className="text-sm font-medium">How visitors get a round</p>
          <div className="grid gap-2 sm:grid-cols-3">
            {([
              ['single', 'Single round', 'Everyone gets one locked round'],
              ['timezone', 'Timezone split', 'East / West / Europe routing'],
              ['pick', 'Visitor picks', 'Visitor chooses a session'],
            ] as const).map(([m, title, desc]) => (
              <Button
                key={m}
                type="button"
                variant={mode === m ? 'default' : 'outline'}
                className="h-auto flex-col items-start py-2 text-left"
                disabled={m === 'pick' && !campaignKey}
                onClick={() => setDraftMode(m)}
              >
                <span className="text-sm font-semibold">{title}</span>
                <span className="text-xs font-normal opacity-80">{desc}</span>
              </Button>
            ))}
          </div>
          {mode === 'single' && (
            <div className="space-y-1.5">
              <label className="text-xs text-muted-foreground">Locked round for every visitor</label>
              <Select value={String(lockedValue)} onValueChange={(v) => setDraftLocked(Number(v))}>
                <SelectTrigger className="w-full sm:w-96">
                  <SelectValue placeholder="Pick a round" />
                </SelectTrigger>
                <SelectContent>
                  {activeRounds.map((r) => (
                    <SelectItem key={`lock-${r.id}`} value={String(r.round_number ?? '')}>
                      Round {r.round_number ?? '?'} — {r.round_name || 'Untitled'}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}
          {mode === 'pick' && campaignKey && (
            <div className="space-y-2">
              <label className="text-xs text-muted-foreground">
                Rounds visitors can choose from (none ticked = all active rounds)
              </label>
              <div className="space-y-2">
                {activeRounds.map((r) => {
                  const n = Number(r.round_number);
                  return (
                    <label key={`pick-${r.id}`} className="flex min-h-[40px] items-center gap-3 rounded-lg border px-3 py-2 text-sm">
                      <Checkbox checked={pickValue.includes(n)} onCheckedChange={() => togglePick(n)} />
                      <span>
                        Round {r.round_number ?? '?'} — {r.round_name || 'Untitled'}
                        {r.first_session_date && (
                          <span className="ml-2 text-xs text-muted-foreground">
                            {new Date(r.first_session_date).toLocaleString('en-US', { timeZone: 'America/Los_Angeles', weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })} PT
                          </span>
                        )}
                      </span>
                    </label>
                  );
                })}
              </div>
              <Button size="sm" variant="outline" disabled={!pickChanged || setPickRounds.isPending} onClick={savePick}>
                <Save className="mr-1.5 h-4 w-4" />
                {setPickRounds.isPending ? 'Saving…' : 'Save rounds'}
              </Button>
            </div>
          )}
          <Button
            size="sm"
            disabled={!modeChanged || saveMode.isPending || (mode === 'single' && lockedValue === '')}
            onClick={() => saveMode.mutate(mode)}
          >
            <Save className="mr-1.5 h-4 w-4" />
            {saveMode.isPending ? 'Saving…' : 'Save mode'}
          </Button>
        </div>

        {mode === 'timezone' && (
        <div className="rounded-xl border p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm font-medium">Timezone routing</p>
            {routingLoading && <p className="text-xs text-muted-foreground">Loading…</p>}
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div className="space-y-1.5">
              <label className="text-xs text-muted-foreground">East / Central timezones → round</label>
              <Select
                value={String(eastValue)}
                onValueChange={(v) => setDraftEast(Number(v))}
              >
                <SelectTrigger className="w-full">
                  <SelectValue placeholder="Pick a round" />
                </SelectTrigger>
                <SelectContent>
                  {activeRounds.map((r) => (
                    <SelectItem key={`east-${r.id}`} value={String(r.round_number ?? '')}>
                      Round {r.round_number ?? '?'} — {r.round_name || 'Untitled'}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs text-muted-foreground">West timezones → round</label>
              <Select
                value={String(westValue)}
                onValueChange={(v) => setDraftWest(Number(v))}
              >
                <SelectTrigger className="w-full">
                  <SelectValue placeholder="Pick a round" />
                </SelectTrigger>
                <SelectContent>
                  {activeRounds.map((r) => (
                    <SelectItem key={`west-${r.id}`} value={String(r.round_number ?? '')}>
                      Round {r.round_number ?? '?'} — {r.round_name || 'Untitled'}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <label className="text-xs text-muted-foreground">
                Europe / Middle East timezones → round (optional)
              </label>
              <Select
                value={String(europeValue)}
                onValueChange={(v) => setDraftEurope(v === 'none' ? 'none' : Number(v))}
              >
                <SelectTrigger className="w-full">
                  <SelectValue placeholder="No Europe round" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">No Europe round (use East / West)</SelectItem>
                  {activeRounds.map((r) => (
                    <SelectItem key={`europe-${r.id}`} value={String(r.round_number ?? '')}>
                      Round {r.round_number ?? '?'} — {r.round_name || 'Untitled'}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Button
              size="sm"
              disabled={!hasChanges || saveRouting.isPending || eastValue === '' || westValue === ''}
              onClick={() => {
                if (eastValue === '' || westValue === '') return;
                saveRouting.mutate({
                  east: Number(eastValue),
                  west: Number(westValue),
                  europe: europeToSave,
                });
              }}
            >
              <Save className="mr-1.5 h-4 w-4" />
              {saveRouting.isPending ? 'Saving…' : 'Save routing'}
            </Button>
            {saveRouting.isSuccess && (
              <span className="text-xs text-green-600">Saved</span>
            )}
            {saveRouting.isError && (
              <span className="text-xs text-destructive">Failed to save</span>
            )}
          </div>
        </div>
        )}

        {activeRounds.length === 0 && (
          <p className="text-sm text-muted-foreground">No active rounds for “{programSlug}”.</p>
        )}

        <div className="grid gap-3 md:grid-cols-2">
          {activeRounds.map((r) => {
            const zones = tzFor(r.round_number);
            const isEast = r.round_number === currentEast;
            const isWest = r.round_number === currentWest;
            const isEurope = currentEurope !== null && r.round_number === currentEurope;
            const isLockedRound = savedMode === 'single' && r.round_number === currentLocked;
            return (
              <div key={r.id} className="rounded-xl border p-4 space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-semibold">
                      Round {r.round_number ?? '?'} — {r.round_name || 'Untitled'}
                    </p>
                    <p className="text-xs text-muted-foreground flex items-center gap-1">
                      <Clock className="h-3 w-3" />
                      {r.first_session_date
                        ? new Date(r.first_session_date).toLocaleString(undefined, {
                            weekday: 'short',
                            month: 'short',
                            day: 'numeric',
                            hour: 'numeric',
                            minute: '2-digit',
                          })
                        : 'No date set'}
                    </p>
                  </div>
                  <Badge className="shrink-0">
                    <Users className="mr-1 h-3 w-3" />
                    {counts.get(r.id)?.size || 0}
                  </Badge>
                </div>

                <div className="text-xs text-muted-foreground">
                  <p className="flex items-center gap-1 font-medium text-foreground">
                    <Globe className="h-3 w-3" />
                    {savedMode === 'single'
                      ? isLockedRound ? 'Locked — every visitor' : 'Not shown on this page'
                      : savedMode === 'pick'
                        ? 'Visitor can pick'
                      : isEast
                      ? 'East / Central timezones'
                      : isWest
                        ? 'West timezones'
                        : isEurope
                          ? 'Europe / Middle East timezones'
                          : 'No automatic timezone routing'}
                  </p>
                  {savedMode === 'timezone' && zones.length > 0 && (
                    <p className="mt-1 leading-relaxed">
                      {zones.slice(0, 8).map(tzLabel).join(' · ')}
                      {zones.length > 8 ? ` · +${zones.length - 8} more` : ''}
                    </p>
                  )}
                </div>

                {!r.google_meet_link && (
                  <p className="text-xs text-destructive">⚠ No Google Meet link set on this round.</p>
                )}
              </div>
            );
          })}
        </div>

        {noRoundCount > 0 && (
          <p className="text-xs text-muted-foreground">
            {noRoundCount} signup(s) have no round tag (registered before timezone routing, or an
            unmatched timezone with no manual pick).
          </p>
        )}
      </CardContent>
    </Card>
  );
}
