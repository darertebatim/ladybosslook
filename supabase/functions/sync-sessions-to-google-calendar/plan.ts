// Pure rules for mirroring live sessions onto Google Calendar.
export interface SyncSession {
  id: string;
  title: string;
  description?: string | null;
  session_date: string;
  duration_minutes?: number | null;
  meeting_link?: string | null;
  status?: string | null;
  roundName?: string | null;
  roundStatus?: string | null;
  roundMeetLink?: string | null;
  programTitle?: string | null;
  isOneOnOne?: boolean;
}
export interface CalendarEvent {
  id: string;
  status?: string;
  summary?: string;
  description?: string;
  location?: string;
  start?: { dateTime?: string };
  end?: { dateTime?: string };
}
export const SYNC_TAG = { key: 'riloSync', value: '1' };

/** Google event ids allow only 0-9 and a-v, so a session's id maps to one stable event. */
export const eventIdFor = (sessionId: string) => `rilo${sessionId.replace(/-/g, '').toLowerCase()}`;

const endOf = (s: SyncSession) => new Date(new Date(s.session_date).getTime() + (s.duration_minutes || 90) * 60000);

/** Upcoming, not cancelled or finished, in a running group round. 1:1 meetings already arrive from Calendly. */
export function belongsOnCalendar(s: SyncSession, now: Date): boolean {
  if (s.isOneOnOne) return false;
  if (!s.session_date || Number.isNaN(new Date(s.session_date).getTime())) return false;
  if (s.status === 'cancelled' || s.status === 'completed') return false;
  if (s.roundStatus !== 'active' && s.roundStatus !== 'upcoming') return false;
  return endOf(s).getTime() > now.getTime();
}

export function buildEvent(s: SyncSession) {
  const link = (s.meeting_link || s.roundMeetLink || '').trim();
  const program = (s.programTitle || '').trim();
  const lines = [s.roundName ? `Round: ${s.roundName}` : '', link ? `Join: ${link}` : '', (s.description || '').trim()].filter(Boolean);
  return {
    id: eventIdFor(s.id),
    status: 'confirmed',
    summary: program ? `${program} — ${s.title}` : s.title,
    description: lines.join('\n'),
    location: link,
    start: { dateTime: new Date(s.session_date).toISOString() },
    end: { dateTime: endOf(s).toISOString() },
    extendedProperties: { private: { [SYNC_TAG.key]: SYNC_TAG.value, sessionId: s.id } },
  };
}
export type DesiredEvent = ReturnType<typeof buildEvent>;

const sameInstant = (a?: string, b?: string) => !!a && !!b && new Date(a).getTime() === new Date(b).getTime();
export function eventMatches(existing: CalendarEvent, wanted: DesiredEvent): boolean {
  return existing.status !== 'cancelled'
    && (existing.summary || '') === wanted.summary
    && (existing.description || '') === wanted.description
    && (existing.location || '') === wanted.location
    && sameInstant(existing.start?.dateTime, wanted.start.dateTime)
    && sameInstant(existing.end?.dateTime, wanted.end.dateTime);
}

/** existing = events this sync created earlier that have not ended yet. */
export function planSync(sessions: SyncSession[], existing: CalendarEvent[], now: Date) {
  const wanted = sessions.filter((s) => belongsOnCalendar(s, now)).map(buildEvent);
  const byId = new Map(existing.map((e) => [e.id, e]));
  const wantedIds = new Set(wanted.map((e) => e.id));
  const create: DesiredEvent[] = [], update: DesiredEvent[] = [];
  let unchanged = 0;
  for (const event of wanted) {
    const current = byId.get(event.id);
    if (!current) create.push(event);
    else if (eventMatches(current, event)) unchanged++;
    else update.push(event);
  }
  // Only future events are removed, so a class marked finished while running keeps its calendar entry.
  const remove = existing.filter((e) => !wantedIds.has(e.id) && e.status !== 'cancelled'
    && !!e.start?.dateTime && new Date(e.start.dateTime).getTime() > now.getTime()).map((e) => e.id);
  return { create, update, remove, unchanged };
}
