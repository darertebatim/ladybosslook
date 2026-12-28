// Mirrors upcoming live sessions onto the connected Google Calendar (admin or scheduled calls only).
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { isInternalOrAdmin } from '../_shared/caller-auth.ts';
import { CalendarEvent, DesiredEvent, planSync, SYNC_TAG, SyncSession } from './plan.ts';

const GATEWAY_URL = 'https://connector-gateway.lovable.dev/google_calendar/calendar/v3';
const CALENDAR = 'primary';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
    status, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);
  if (!(await isInternalOrAdmin(req))) return json({ error: 'Only admins can update the calendar.' }, 403);

  const apiKey = Deno.env.get('LOVABLE_API_KEY');
  const connectionKey = Deno.env.get('GOOGLE_CALENDAR_API_KEY');
  if (!apiKey || !connectionKey) return json({ error: 'Google Calendar is not connected. Check the connection in Lovable.' }, 503);
  const headers = { Authorization: `Bearer ${apiKey}`, 'X-Connection-Api-Key': connectionKey, 'Content-Type': 'application/json' };

  async function google(method: string, path: string, params: Record<string, string> = {}, body?: unknown) {
    const url = new URL(`${GATEWAY_URL}/calendars/${CALENDAR}/events${path}`);
    for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
    const res = await fetch(url, { method, headers, body: body ? JSON.stringify(body) : undefined });
    const text = await res.text();
    return { ok: res.ok, status: res.status, text, data: text && res.ok ? JSON.parse(text) : null };
  }
  const fail = (what: string, r: { status: number; text: string }) => {
    console.error(`Google Calendar ${what} failed [${r.status}]: ${r.text}`);
    return { status: r.status, message: `Google Calendar ${what} failed`, details: r.text };
  };

  try {
    const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
    const now = new Date();
    // A session can run a few hours, so look back one day and let the rules drop the ended ones.
    const from = new Date(now.getTime() - 24 * 3600 * 1000).toISOString();
    const rows: any[] = [];
    for (let page = 0; ; page++) {
      const { data, error } = await db.from('program_sessions')
        .select('id,title,description,session_date,duration_minutes,meeting_link,status,program_rounds!inner(round_name,program_slug,google_meet_link,status)')
        .gte('session_date', from).order('session_date').order('id').range(page * 1000, page * 1000 + 999);
      if (error) throw { status: 500, message: 'Could not read the live sessions', details: error.message };
      rows.push(...(data ?? []));
      if ((data ?? []).length < 1000) break;
    }
    const { data: programs, error: programError } = await db.from('program_catalog').select('slug,title,is_one_on_one');
    if (programError) throw { status: 500, message: 'Could not read the programs', details: programError.message };
    const programBySlug = new Map((programs ?? []).map((p: any) => [p.slug, p]));
    const sessions: SyncSession[] = rows.map((r) => {
      const round = r.program_rounds;
      const program = programBySlug.get(round?.program_slug);
      return {
        id: r.id, title: r.title, description: r.description, session_date: r.session_date,
        duration_minutes: r.duration_minutes, meeting_link: r.meeting_link, status: r.status,
        roundName: round?.round_name, roundStatus: round?.status, roundMeetLink: round?.google_meet_link,
        programTitle: program?.title ?? round?.program_slug, isOneOnOne: !!program?.is_one_on_one,
      };
    });

    const existing: CalendarEvent[] = [];
    let pageToken: string | undefined;
    do {
      const r = await google('GET', '', {
        privateExtendedProperty: `${SYNC_TAG.key}=${SYNC_TAG.value}`, timeMin: now.toISOString(),
        singleEvents: 'true', showDeleted: 'true', maxResults: '250', ...(pageToken ? { pageToken } : {}),
      });
      if (!r.ok) throw fail('read', r);
      existing.push(...(r.data.items ?? []));
      pageToken = r.data.nextPageToken;
    } while (pageToken);

    const plan = planSync(sessions, existing, now);
    const put = async (event: DesiredEvent) => {
      const r = await google('PUT', `/${event.id}`, {}, event);
      if (!r.ok) throw fail('update', r);
    };
    for (const event of plan.create) {
      const r = await google('POST', '', {}, event);
      // 409: this session's event exists already (for example it was deleted in Google) — bring it back.
      if (r.status === 409) await put(event);
      else if (!r.ok) throw fail('create', r);
    }
    for (const event of plan.update) await put(event);
    for (const id of plan.remove) {
      const r = await google('DELETE', `/${id}`);
      if (!r.ok && r.status !== 404 && r.status !== 410) throw fail('remove', r);
    }
    return json({ created: plan.create.length, updated: plan.update.length, removed: plan.remove.length, unchanged: plan.unchanged });
  } catch (error) {
    const f = error as { status?: number; message?: string; details?: string };
    if (!f.status) console.error('Calendar sync failed', error);
    return json({ error: f.message ?? 'Unable to update Google Calendar.', status: f.status, details: f.details ?? String((error as Error)?.message ?? '') }, f.status && f.status >= 400 ? f.status : 500);
  }
});
