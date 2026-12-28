export interface AdminBooking {
  id: string;
  invitee_name: string | null;
  invitee_email: string;
  start_time: string | null;
  end_time: string | null;
  status: string;
  user_id: string | null;
  program_slug: string | null;
  event_name: string | null;
  join_url: string | null;
  cancel_url: string | null;
  reschedule_url: string | null;
}
export function bookingPhase(b: AdminBooking, now: number): 'upcoming' | 'past' | 'cancelled' | 'unscheduled' {
  if (b.status === 'canceled' || b.status === 'cancelled') return 'cancelled';
  if (!b.start_time || !Number.isFinite(Date.parse(b.start_time))) return 'unscheduled';
  return Date.parse(b.end_time || b.start_time) >= now ? 'upcoming' : 'past';
}
export function filterBookings(bookings: AdminBooking[], filters: { view: string; search: string; program: string; event: string }, now: number) {
  const search = filters.search.trim().toLowerCase();
  return bookings.filter(b =>
    (filters.view === 'all' || bookingPhase(b, now) === filters.view) &&
    (filters.program === 'all' || b.program_slug === filters.program) &&
    (filters.event === 'all' || b.event_name === filters.event) &&
    (!search || [b.invitee_name, b.invitee_email, b.event_name].some(v => v?.toLowerCase().includes(search)))
  ).sort((a, b) => {
    const first = a.start_time ? Date.parse(a.start_time) : 0;
    const second = b.start_time ? Date.parse(b.start_time) : 0;
    return filters.view === 'upcoming' ? first - second : second - first;
  });
}
export function safeBookingUrl(value: string | null) {
  if (!value) return undefined;
  try { const url = new URL(value); return url.protocol === 'https:' ? url.href : undefined; } catch { return undefined; }
}
