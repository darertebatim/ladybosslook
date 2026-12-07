import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Send, Loader2 } from 'lucide-react';
import { toast } from 'sonner';

interface Row {
  email: string;
  round_id: string | null;
  reminder_sent_at: string | null;
  join_now_sent_at: string | null;
  next_session_sent_at: string | null;
  morning_sent_at: string | null;
}

interface RoundRow {
  id: string;
  round_name: string | null;
  first_session_date: string | null;
  status: string | null;
  round_number: number | null;
}

type SendKey =
  | 'test'
  | 'all'
  | 'join-test'
  | 'join-all'
  | 'next-test'
  | 'next-all'
  | 'morning-test'
  | 'morning-all'
  | null;

interface Props {
  /** campaign key understood by the send-sixtraps-reminder edge function */
  campaignKey: string;
  programSlug: string;
  sources: string[];
  /** e.g. /l/igadsfree — shown in the "next session" description */
  signupPath: string;
  /** Only show the "Missed it? Next session" invite card. */
  nextSessionOnly?: boolean;
}

export function WebinarEmailSender({ campaignKey, programSlug, sources, signupPath, nextSessionOnly }: Props) {
  const [testEmail, setTestEmail] = useState('');
  const [sending, setSending] = useState<SendKey>(null);
  const [roundChoice, setRoundChoice] = useState('auto');
  const [onlyUnsent, setOnlyUnsent] = useState(true);
  const [onlyUnsentJoinNow, setOnlyUnsentJoinNow] = useState(true);
  const [onlyUnsentMorning, setOnlyUnsentMorning] = useState(true);
  const [nextAudienceRound, setNextAudienceRound] = useState('all');
  const [onlyUnsentNext, setOnlyUnsentNext] = useState(true);

  const { data: rounds } = useQuery({
    queryKey: ['webinar-email-rounds', programSlug],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('program_rounds')
        .select('id, round_name, round_number, first_session_date, status')
        .eq('program_slug', programSlug)
        .order('first_session_date', { ascending: true });
      if (error) throw error;
      return (data || []) as RoundRow[];
    },
  });

  const { data: autoRoundId } = useQuery({
    queryKey: ['webinar-email-auto-round', programSlug],
    queryFn: async () => {
      const { data } = await supabase
        .from('program_auto_enrollment')
        .select('round_id')
        .eq('program_slug', programSlug)
        .maybeSingle();
      return (data as any)?.round_id ?? null;
    },
  });

  const { data, refetch } = useQuery({
    queryKey: ['webinar-email-signups', campaignKey, sources.join(',')],
    staleTime: 0,
    refetchOnMount: 'always',
    queryFn: async () => {
      const all: Row[] = [];
      for (let from = 0; ; from += 1000) {
        const { data, error } = await supabase
          .from('form_submissions')
          .select(
            'email, round_id, reminder_sent_at, join_now_sent_at, next_session_sent_at, morning_sent_at, meta',
          )
          .in('source', sources)
          .order('submitted_at', { ascending: false })
          .order('id', { ascending: true })
          .range(from, from + 999);
        if (error) throw error;
        all.push(...((data || []) as unknown as Row[]));
        if (!data || data.length < 1000) break;
      }
      return all;
    },
  });

  const rows = data || [];
  const effectiveRoundId = roundChoice === 'auto' ? autoRoundId : roundChoice;
  const selectedRound = rounds?.find((r) => r.id === effectiveRoundId) || null;
  const baseRoundKey = selectedRound
    ? String(selectedRound.round_number ?? selectedRound.id)
    : null;
  const roundKeys = selectedRound && baseRoundKey
    ? ['startads', 'powerfree', 'igfreewebinar'].includes(programSlug)
      ? [`${programSlug}-${baseRoundKey}`, ...(programSlug === 'igfreewebinar' ? [baseRoundKey] : [])]
      : [baseRoundKey]
    : [];

  // Real delivery log for the selected round (automatic + manual sends).
  const { data: deliveryLog, refetch: refetchLog } = useQuery({
    queryKey: ['webinar-round-delivery-log', roundKeys.join(',')],
    enabled: roundKeys.length > 0,
    staleTime: 0,
    refetchInterval: 60_000,
    queryFn: async () => {
      const out: { recipient: string; event_type: string; occurred_at: string; tags: any }[] = [];
      for (let from = 0; from < 40000; from += 1000) {
        const { data, error } = await supabase
          .from('email_delivery_events')
          .select('recipient, event_type, occurred_at, tags')
          .in('tags->>campaign', ['webinar_day', 'live_followup'])
          .in('tags->>round', roundKeys)
          .range(from, from + 999);
        if (error) throw error;
        out.push(...((data || []) as any[]));
        if (!data || data.length < 1000) break;
      }
      return out;
    },
  });

  const hasNurture = ['igfreewebinar', 'powerfree'].includes(programSlug);
  const KIND_LABELS: { kind: string; campaign: string; label: string }[] = [
    ...(hasNurture
      ? [{ kind: 'nurture1', campaign: 'webinar_day', label: '1 day after signup' }]
      : []),
    { kind: 'reminder', campaign: 'webinar_day', label: 'Reminder (video + calendar)' },
    ...(hasNurture
      ? [{ kind: 'nurture2', campaign: 'webinar_day', label: '1 day before the webinar' }]
      : []),
    { kind: 'morning', campaign: 'webinar_day', label: 'Morning of the webinar' },
    { kind: 'onehour', campaign: 'webinar_day', label: '1 hour before' },
    { kind: 'start', campaign: 'webinar_day', label: 'Starting now' },
    { kind: programSlug === 'igfreewebinar' ? '2h' : '3h', campaign: 'live_followup', label: programSlug === 'igfreewebinar' ? 'Follow-up +2h (gift attendees)' : 'Follow-up +3h' },
    { kind: '24h', campaign: 'live_followup', label: programSlug === 'igfreewebinar' ? 'Follow-up +24h (gift attendees)' : 'Follow-up +24h' },
  ];

  const kindStats = (kind: string, campaign: string) => {
    const evs = (deliveryLog || []).filter(
      (e) => e.tags?.kind === kind && e.tags?.campaign === campaign,
    );
    const uniq = (types: string[]) =>
      new Set(
        evs
          .filter((e) => types.includes(e.event_type))
          .map((e) => String(e.recipient || '').toLowerCase()),
      );
    const sentSet = uniq(['sent', 'delivered']);
    const last = evs
      .filter((e) => e.event_type === 'sent')
      .map((e) => e.occurred_at)
      .sort()
      .pop();
    return {
      sentSet,
      sent: sentSet.size,
      delivered: uniq(['delivered']).size,
      opened: uniq(['opened']).size,
      failed: uniq(['bounced', 'suppressed', 'failed']).size,
      last,
    };
  };

  const roundLabel = (id: string | null) => {
    if (!id) return '—';
    const r = rounds?.find((x) => x.id === id);
    if (!r) return 'Unknown';
    const d = r.first_session_date
      ? new Date(r.first_session_date).toLocaleDateString(undefined, {
          month: 'short',
          day: 'numeric',
        })
      : '';
    return `${r.round_name || 'Round'}${d ? ` · ${d}` : ''}`;
  };

  const uniqueEmails = (list: Row[]) =>
    new Set(list.map((r) => String(r.email || '').trim().toLowerCase()).filter(Boolean)).size;

  const reminderSent = kindStats('reminder', 'webinar_day').sentSet;
  const morningSent = kindStats('morning', 'webinar_day').sentSet;
  const startSent = kindStats('start', 'webinar_day').sentSet;
  const inSet = (s: Set<string>, r: Row) => s.has(String(r.email || '').trim().toLowerCase());

  const targetCount = uniqueEmails(
    rows.filter(
      (r) =>
        (!effectiveRoundId || r.round_id === effectiveRoundId) &&
        (!onlyUnsent || (!r.reminder_sent_at && !inSet(reminderSent, r))),
    ),
  );
  const joinNowTargetCount = uniqueEmails(
    rows.filter(
      (r) =>
        (!effectiveRoundId || r.round_id === effectiveRoundId) &&
        (!onlyUnsentJoinNow || (!r.join_now_sent_at && !inSet(startSent, r))),
    ),
  );
  const morningTargetCount = uniqueEmails(
    rows.filter(
      (r) =>
        (!effectiveRoundId || r.round_id === effectiveRoundId) &&
        (!onlyUnsentMorning || (!r.morning_sent_at && !inSet(morningSent, r))),
    ),
  );
  const roundSignupCount = uniqueEmails(
    rows.filter((r) => !effectiveRoundId || r.round_id === effectiveRoundId),
  );
  const nextSessionTargetCount = uniqueEmails(
    rows.filter(
      (r) =>
        (nextAudienceRound === 'all' || r.round_id === nextAudienceRound) &&
        (!onlyUnsentNext || !r.next_session_sent_at),
    ),
  );


  const [nurtureSending, setNurtureSending] = useState<string | null>(null);
  async function sendNurtureTest(kind: 'nurture1' | 'nurture2') {
    if (!testEmail.trim()) return toast.error('Enter a test email first');
    if (!effectiveRoundId) return toast.error('Select a round first');
    setNurtureSending(kind);
    try {
      const { data, error } = await supabase.functions.invoke('send-webinar-day-emails', {
        body: { round_id: effectiveRoundId, kind, testEmail: testEmail.trim() },
      });
      if (error) throw error;
      const r = Array.isArray((data as any)?.results) ? (data as any).results[0] : data;
      if (r?.skipped) toast.error(String(r.skipped));
      else toast.success(`Test sent to ${testEmail.trim()}`);
    } catch (e: any) {
      toast.error(e?.message || 'Send failed');
    } finally {
      setNurtureSending(null);
    }
  }

  async function send(
    mode: 'test' | 'all',
    joinNow = false,
    nextSession = false,
    morningOf = false,
  ) {
    const key = (nextSession
      ? `next-${mode}`
      : joinNow
        ? `join-${mode}`
        : morningOf
          ? `morning-${mode}`
          : mode) as SendKey;

    if (mode === 'test' && !testEmail.trim()) {
      toast.error('Enter a test email first');
      return;
    }
    if (mode === 'all') {
      const count = nextSession
        ? nextSessionTargetCount
        : morningOf
          ? morningTargetCount
          : joinNow
            ? joinNowTargetCount
            : targetCount;
      const what = nextSession
        ? '"next session" invite'
        : morningOf
          ? '"morning of webinar" email'
          : joinNow
            ? '"starting now" email'
            : 'reminder email';
      if (!window.confirm(`Send the ${what} to ${count} signup(s)?`)) return;
    }

    setSending(key);
    try {
      const effectiveOnlyUnsent = nextSession
        ? onlyUnsentNext
        : joinNow
          ? onlyUnsentJoinNow
          : morningOf
            ? onlyUnsentMorning
            : onlyUnsent;
      const body =
        mode === 'test'
          ? {
              campaign: campaignKey,
              testEmail: testEmail.trim(),
              roundId: nextSession || roundChoice === 'auto' ? undefined : roundChoice,
              joinNow,
              nextSession,
              morningOf,
            }
          : nextSession
            ? {
                campaign: campaignKey,
                nextSession: true,
                audienceRoundId: nextAudienceRound === 'all' ? undefined : nextAudienceRound,
                onlyUnsent: onlyUnsentNext,
              }
            : {
                campaign: campaignKey,
                roundId: roundChoice === 'auto' ? undefined : roundChoice,
                onlyUnsent: effectiveOnlyUnsent,
                joinNow,
                morningOf,
              };

      // Large sends are split into batches of 50 so the edge function never
      // hits its time limit. Each batch marks its recipients as sent, so the
      // next call automatically picks up where the previous one stopped.
      // (Only possible when "only unsent" is on — otherwise every batch would
      // re-send to the same people.)
      const BATCH = 50;
      const canBatch = mode === 'all' && effectiveOnlyUnsent;
      let totalSent = 0;
      let totalFailed = 0;
      do {
        // Make sure we send a fresh login token (stale tabs caused "unauthorized")
        const { data: sess } = await supabase.auth.getSession();
        const expiresAt = sess.session?.expires_at ?? 0;
        if (!sess.session || expiresAt * 1000 < Date.now() + 60_000) {
          await supabase.auth.refreshSession();
        }
        const { data, error } = await supabase.functions.invoke('send-sixtraps-reminder', {
          body: canBatch ? { ...body, batchLimit: BATCH } : body,
        });
        if (error) {
          let detail = error.message;
          try {
            const ctx = (error as any).context;
            if (ctx && typeof ctx.json === 'function') {
              const j = await ctx.json();
              detail = `${ctx.status ?? ''} ${j?.error || j?.message || JSON.stringify(j)}`.trim();
            }
          } catch {
            /* keep default message */
          }
          if (totalSent > 0) detail = `${detail} (already sent ${totalSent})`;
          throw new Error(detail);
        }
        const sent = (data as any)?.sent ?? 0;
        const failed = (data as any)?.failed ?? 0;
        totalSent += sent;
        totalFailed += failed;
        const remaining = (data as any)?.remaining;
        if (!canBatch) break;
        if (typeof remaining === 'number' ? remaining <= 0 : sent + failed < BATCH) break;
      } while (true);
      toast.success(`Sent ${totalSent} · failed ${totalFailed}`);
      refetch();
      refetchLog();
    } catch (e: any) {
      toast.error(e?.message || 'Failed to send');
    } finally {
      setSending(null);
    }
  }

  const spinner = (key: SendKey) =>
    sending === key ? (
      <Loader2 className="mr-1 h-4 w-4 animate-spin" />
    ) : (
      <Send className="mr-1 h-4 w-4" />
    );

  const fmt = (iso?: string) =>
    iso
      ? new Date(iso).toLocaleString(undefined, {
          month: 'short',
          day: 'numeric',
          hour: 'numeric',
          minute: '2-digit',
        })
      : '';

  if (nextSessionOnly) {
    return (
      <div className="space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          <Input value={testEmail} onChange={(e) => setTestEmail(e.target.value)} placeholder="test@email.com" className="w-64" />
          <span className="text-xs text-muted-foreground">Test email address</span>
        </div>
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">“Missed it? Next session” invite</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <p className="text-sm text-muted-foreground">
            Farsi email for people who missed the live class: announces the next session (auto-uses
            the next upcoming round and its times per city) with a big button to{' '}
            <span dir="ltr">{signupPath}</span> to sign up.
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <Select value={nextAudienceRound} onValueChange={setNextAudienceRound}>
              <SelectTrigger className="w-72">
                <SelectValue placeholder="Audience round" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All signups (any round)</SelectItem>
                {(rounds || []).map((r) => (
                  <SelectItem key={r.id} value={r.id}>
                    {roundLabel(r.id)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={onlyUnsentNext}
                onChange={(e) => setOnlyUnsentNext(e.target.checked)}
              />
              Only those who haven't received it
            </label>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => send('test', false, true)}
              disabled={!!sending}
            >
              {spinner('next-test')} Send test
            </Button>
            <Button size="sm" onClick={() => send('all', false, true)} disabled={!!sending}>
              {spinner('next-all')} Send invite to {nextSessionTargetCount}
            </Button>
          </div>
        </CardContent>
      </Card>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Round email status</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="flex flex-wrap items-center gap-3">
            <Select value={roundChoice} onValueChange={setRoundChoice}>
              <SelectTrigger className="w-72">
                <SelectValue placeholder="Select round" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="auto">
                  Auto (enrollment round){autoRoundId ? ` · ${roundLabel(autoRoundId)}` : ''}
                </SelectItem>
                {(rounds || []).map((r) => (
                  <SelectItem key={r.id} value={r.id}>
                    {roundLabel(r.id)} {r.status !== 'active' ? `(${r.status})` : ''}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <span className="text-sm text-muted-foreground">{roundSignupCount} signups in this round</span>
          </div>
          <div className="divide-y rounded-md border">
            {KIND_LABELS.map(({ kind, campaign, label }) => {
              const s = kindStats(kind, campaign);
              return (
                <div key={kind} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-sm">
                  <span className="font-medium">{label}</span>
                  {s.sent > 0 ? (
                    <span className="text-foreground">
                      ✅ Sent to {s.sent} · delivered {s.delivered} · opened {s.opened}
                      {s.failed ? ` · failed ${s.failed}` : ''}
                      <span className="text-muted-foreground"> — {fmt(s.last)}</span>
                    </span>
                  ) : (
                    <span className="text-muted-foreground">Not sent yet (automatic)</span>
                  )}
                </div>
              );
            })}
          </div>
          <p className="text-xs text-muted-foreground">
            From the real delivery log. Refreshes every minute. Manual sends below only go to people not
            in this log.
          </p>
        </CardContent>
      </Card>

      <details className="rounded-lg border bg-card">
        <summary className="cursor-pointer px-4 py-3 text-sm font-medium">
          Manual send / recovery (only if an automatic email failed)
        </summary>
        <div className="space-y-4 p-4 pt-0">
      {hasNurture && (
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Value emails (1 day after signup / 1 day before)</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <p className="text-sm text-muted-foreground">
            These send automatically. Use this to send yourself a test of either email for the round
            selected above.
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <Input
              value={testEmail}
              onChange={(e) => setTestEmail(e.target.value)}
              placeholder="test@email.com"
              className="w-64"
            />
            <Button variant="outline" size="sm" onClick={() => sendNurtureTest('nurture1')} disabled={!!nurtureSending}>
              {nurtureSending === 'nurture1' && <Loader2 className="mr-1 h-4 w-4 animate-spin" />}
              Test “1 day after signup”
            </Button>
            <Button variant="outline" size="sm" onClick={() => sendNurtureTest('nurture2')} disabled={!!nurtureSending}>
              {nurtureSending === 'nurture2' && <Loader2 className="mr-1 h-4 w-4 animate-spin" />}
              Test “1 day before”
            </Button>
          </div>
        </CardContent>
      </Card>
      )}

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Reminder email (prerequisite video + calendar)</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <p className="text-sm text-muted-foreground">
            Sends the Farsi reminder with the prerequisite video link, an add-to-calendar button, and
            session times for Los Angeles, Vancouver, New York/Toronto, Chicago/Texas and Sydney.
            Uses the round selected above.
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={onlyUnsent}
                onChange={(e) => setOnlyUnsent(e.target.checked)}
              />
              Only those who haven't received it
            </label>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Input
              value={testEmail}
              onChange={(e) => setTestEmail(e.target.value)}
              placeholder="test@email.com"
              className="w-64"
            />
            <Button variant="outline" size="sm" onClick={() => send('test')} disabled={!!sending}>
              {spinner('test')} Send test
            </Button>
            <Button size="sm" onClick={() => send('all')} disabled={!!sending}>
              {spinner('all')} Send to {targetCount}
            </Button>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">“Morning of the webinar” email</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <p className="text-sm text-muted-foreground">
            Long Farsi email with the campaign hook, session times per city, and a big join button to
            the selected round’s Meet link. Uses the round selected above.
          </p>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={onlyUnsentMorning}
              onChange={(e) => setOnlyUnsentMorning(e.target.checked)}
            />
            Only those who haven't received it
          </label>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => send('test', false, false, true)}
              disabled={!!sending}
            >
              {spinner('morning-test')} Send test
            </Button>
            <Button
              size="sm"
              onClick={() => send('all', false, false, true)}
              disabled={!!sending}
            >
              {spinner('morning-all')} Send morning email to {morningTargetCount}
            </Button>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">“Starting now” email (join link)</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <p className="text-sm text-muted-foreground">
            Short Farsi email: “وبینار در حال شروع است” with a big join button to the round’s Google
            Meet link. Tracked separately from the reminder email. Sends only to signups of the round
            selected in the first card — pick Round 1 or Round 2 there and send each separately.
          </p>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={onlyUnsentJoinNow}
              onChange={(e) => setOnlyUnsentJoinNow(e.target.checked)}
            />
            Only those who haven't received it
          </label>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => send('test', true)}
              disabled={!!sending}
            >
              {spinner('join-test')} Send test
            </Button>
            <Button size="sm" onClick={() => send('all', true)} disabled={!!sending}>
              {spinner('join-all')} Send “starting now” to {joinNowTargetCount}
            </Button>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">“Missed it? Next session” invite</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <p className="text-sm text-muted-foreground">
            Farsi email for people who missed the live class: announces the next session (auto-uses
            the next upcoming round and its times per city) with a big button to{' '}
            <span dir="ltr">{signupPath}</span> to sign up.
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <Select value={nextAudienceRound} onValueChange={setNextAudienceRound}>
              <SelectTrigger className="w-72">
                <SelectValue placeholder="Audience round" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All signups (any round)</SelectItem>
                {(rounds || []).map((r) => (
                  <SelectItem key={r.id} value={r.id}>
                    {roundLabel(r.id)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={onlyUnsentNext}
                onChange={(e) => setOnlyUnsentNext(e.target.checked)}
              />
              Only those who haven't received it
            </label>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => send('test', false, true)}
              disabled={!!sending}
            >
              {spinner('next-test')} Send test
            </Button>
            <Button size="sm" onClick={() => send('all', false, true)} disabled={!!sending}>
              {spinner('next-all')} Send invite to {nextSessionTargetCount}
            </Button>
          </div>
        </CardContent>
      </Card>
        </div>
      </details>
    </div>
  );
}
