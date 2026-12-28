import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useSearchParams } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { FunctionsHttpError } from "@supabase/supabase-js";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Calendar, RefreshCw, Video, ExternalLink } from "lucide-react";
import { toast } from "sonner";
import { format } from "date-fns";
import { AdminBooking, bookingPhase, filterBookings, safeBookingUrl } from "@/lib/adminBookings";

export function OneOnOneBookingsPanel({ programSlug, included, className = "space-y-5" }: { programSlug?: string; included?: number; className?: string }) {
  const [busy, setBusy] = useState(false);
  const [params, setParams] = useSearchParams();
  const [page, setPage] = useState(0);
  const rawView = params.get('view') || 'upcoming';
  const view = ['upcoming', 'past', 'cancelled', 'all'].includes(rawView) ? rawView : 'upcoming';
  const search = params.get('search') || '';
  const program = programSlug || params.get('program') || 'all';
  const event = params.get('event') || 'all';
  const update = (key: string, value: string) => {
    setPage(0);
    setParams(previous => { const next = new URLSearchParams(previous); if (value) next.set(key, value); else next.delete(key); return next; }, { replace: true });
  };
  const { data: bookings = [], isLoading, error, refetch, isFetching } = useQuery({
    queryKey: ['admin-1on1-bookings', programSlug ?? 'all'],
    queryFn: async () => {
      const rows: AdminBooking[] = [];
      for (let offset = 0; ; offset += 500) {
        let query = supabase.from('one_on_one_bookings').select('id, invitee_name, invitee_email, start_time, end_time, status, user_id, program_slug, event_name, join_url, cancel_url, reschedule_url');
        if (programSlug) query = query.eq('program_slug', programSlug);
        const { data, error } = await query.order('start_time', { ascending: false }).order('id').range(offset, offset + 499);
        if (error) throw error;
        rows.push(...(data || []));
        if ((data || []).length < 500) break;
      }
      return rows;
    },
    refetchInterval: 60000,
  });
  const { data: titles = [], error: titlesError } = useQuery({
    queryKey: ['admin-1on1-bookings-titles'],
    queryFn: async () => { const { data, error } = await supabase.from('program_catalog').select('slug, title'); if (error) throw error; return data || []; },
  });
  const activate = async () => {
    setBusy(true);
    try {
      const { data, error } = await supabase.functions.invoke('calendly-setup-webhook');
      if (error) throw new Error(error instanceof FunctionsHttpError ? await error.context.text() : error.message);
      if (data?.error) throw new Error(data.error);
      toast.success('Calendly sync is on — new bookings will appear here.');
      await refetch();
    } catch (err) { toast.error(`Calendly sync failed: ${err instanceof Error ? err.message : 'Please try again.'}`); }
    finally { setBusy(false); }
  };
  const now = Date.now();
  const filtered = filterBookings(bookings, { view, search, program, event }, now);
  const currentPage = Math.min(page, Math.max(0, Math.ceil(filtered.length / 20) - 1));
  const visible = filtered.slice(currentPage * 20, currentPage * 20 + 20);
  const titleFor = (slug: string | null) => titles.find(t => t.slug === slug)?.title || slug || 'Not linked to a program';
  const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const counts = { upcoming: 0, past: 0, cancelled: 0 };
  bookings.forEach(b => { const phase = bookingPhase(b, now); if (phase in counts) counts[phase]++; });
  const events = Array.from(new Set(bookings.map(b => b.event_name).filter(Boolean))).sort();
  const activeCounts: Record<string, number> = {};
  bookings.filter(b => b.status === 'active').forEach(b => { activeCounts[b.invitee_email] = (activeCounts[b.invitee_email] || 0) + 1; });
  return <div className={className}>
    <div className="flex flex-wrap items-center justify-between gap-3">
      <p className="text-sm">Times shown in {timezone}. Refresh reloads saved bookings.</p>
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" disabled={isFetching} onClick={() => refetch()}><RefreshCw className={`mr-2 h-4 w-4 ${isFetching ? 'animate-spin' : ''}`} />Refresh</Button>
        <Button variant="outline" disabled={busy} onClick={activate}>{busy ? 'Connecting…' : 'Turn on Calendly sync'}</Button>
      </div>
    </div>
    <div className="grid grid-cols-3 gap-3">
      {(['upcoming', 'past', 'cancelled'] as const).map(key => <button key={key} onClick={() => update('view', key)} aria-pressed={view === key} className={`min-h-24 rounded-xl p-4 text-left active:scale-[0.99] ${view === key ? 'bg-primary text-primary-foreground' : 'bg-muted text-foreground'}`}>
        <span className="block text-sm capitalize">{key}</span><span className="text-2xl font-bold">{isLoading || error ? '—' : counts[key]}</span>
      </button>)}
    </div>
    <div className="flex flex-wrap gap-3">
      <Input aria-label="Search bookings" placeholder="Search name, email or meeting…" value={search} onChange={e => update('search', e.target.value)} className="min-w-0 flex-1 basis-56" />
      <Select value={view} onValueChange={v => update('view', v)}><SelectTrigger aria-label="Booking status" className="w-40"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="upcoming">Upcoming</SelectItem><SelectItem value="past">Past</SelectItem><SelectItem value="cancelled">Cancelled</SelectItem><SelectItem value="all">All bookings</SelectItem></SelectContent></Select>
      {!programSlug && <Select value={program} onValueChange={v => update('program', v)}><SelectTrigger aria-label="Program" className="w-full sm:w-56"><SelectValue placeholder="All programs" /></SelectTrigger><SelectContent><SelectItem value="all">All programs</SelectItem>{titles.map(t => <SelectItem key={t.slug} value={t.slug}>{t.title}</SelectItem>)}</SelectContent></Select>}
      <Select value={event} onValueChange={v => update('event', v)}><SelectTrigger aria-label="Meeting type" className="w-full sm:w-56"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">All meeting types</SelectItem>{events.map(e => <SelectItem key={e} value={e}>{e}</SelectItem>)}</SelectContent></Select>
    </div>
    {titlesError && <p role="alert" className="text-destructive">Program names could not load. Refresh to try again.</p>}
    {isLoading ? <p role="status">Loading bookings…</p> : error ? <div role="alert" className="rounded-xl bg-muted p-6"><p>Bookings could not load. Please try refreshing.</p></div> : !visible.length ? <div className="rounded-xl bg-muted py-12 text-center"><Calendar className="mx-auto mb-3 h-8 w-8" /><h3 className="font-semibold">{bookings.length ? 'No matching bookings' : 'No bookings yet'}</h3><p className="mt-2 text-sm">{bookings.length ? 'Try another status, program or search.' : 'Meetings saved from Calendly will appear here.'}</p>{bookings.length > 0 && <Button className="mt-4" variant="outline" onClick={() => { setPage(0); setParams(previous => { const next = new URLSearchParams(previous); ['view','search','program','event'].forEach(k => next.delete(k)); next.set('view','all'); return next; }); }}>Clear filters</Button>}</div> : <>
      <p className="text-sm">{filtered.length} matching {filtered.length === 1 ? 'booking' : 'bookings'}</p>
      <ul className="space-y-3">{visible.map(b => {
        const phase = bookingPhase(b, now);
        const join = safeBookingUrl(b.join_url), reschedule = safeBookingUrl(b.reschedule_url), cancel = safeBookingUrl(b.cancel_url);
        return <li key={b.id} className="rounded-xl border bg-card p-4">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="min-w-0 flex-1"><div className="flex flex-wrap items-center gap-2"><h3 className="font-semibold break-words">{b.invitee_name || b.invitee_email}</h3><Badge variant={phase === 'upcoming' ? 'default' : 'secondary'}>{phase === 'unscheduled' ? 'No time saved' : phase === 'upcoming' ? 'Upcoming' : phase === 'past' ? 'Past' : 'Cancelled'}</Badge></div>
              <p className="mt-1 break-all text-sm">{b.invitee_email}</p><p className="mt-1 text-sm">{b.event_name || '1:1 meeting'} · {titleFor(b.program_slug)}</p>
              {!b.user_id && <p className="mt-1 text-xs text-destructive">No matching Rilo account</p>}
              {included && <p className="text-xs">{activeCounts[b.invitee_email] || 0}/{included} booked meetings</p>}
            </div>
            <div className="lg:w-56"><p className="font-medium text-sm">{b.start_time && Number.isFinite(Date.parse(b.start_time)) ? format(new Date(b.start_time), 'EEE, MMM d, yyyy') : 'Date unavailable'}</p><p className="text-sm">{b.start_time && Number.isFinite(Date.parse(b.start_time)) ? format(new Date(b.start_time), 'h:mm a') : '—'}{b.end_time && Number.isFinite(Date.parse(b.end_time)) ? ` – ${format(new Date(b.end_time), 'h:mm a')}` : ''}</p></div>
            <div className="flex flex-wrap gap-2 lg:max-w-72">{phase === 'upcoming' && <>
              {join && <Button asChild><a href={join} target="_blank" rel="noopener noreferrer"><Video className="mr-2 h-4 w-4" />Join</a></Button>}
              {reschedule && <Button asChild variant="outline"><a href={reschedule} target="_blank" rel="noopener noreferrer">Reschedule<ExternalLink className="ml-2 h-3 w-3" /></a></Button>}
              {cancel && <Button asChild variant="outline"><a href={cancel} target="_blank" rel="noopener noreferrer">Cancel<ExternalLink className="ml-2 h-3 w-3" /></a></Button>}
            </>}{phase === 'upcoming' && !join && !reschedule && !cancel && <span className="text-xs">No meeting links saved</span>}</div>
          </div>
        </li>;
      })}</ul>
      {filtered.length > 20 && <div className="flex items-center justify-between gap-2"><Button variant="outline" disabled={currentPage === 0} onClick={() => setPage(currentPage - 1)}>Previous</Button><p className="text-sm">Page {currentPage + 1} of {Math.ceil(filtered.length / 20)}</p><Button variant="outline" disabled={(currentPage + 1) * 20 >= filtered.length} onClick={() => setPage(currentPage + 1)}>Next</Button></div>}
    </>}
  </div>;
}
