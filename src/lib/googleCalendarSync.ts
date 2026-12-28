import { FunctionsHttpError } from '@supabase/supabase-js';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';

export interface CalendarSyncResult { created: number; updated: number; removed: number; unchanged: number }

export function calendarSyncSummary(r: CalendarSyncResult): string {
  const parts = [r.created && `${r.created} added`, r.updated && `${r.updated} updated`, r.removed && `${r.removed} removed`].filter(Boolean);
  return parts.length ? `Google Calendar: ${parts.join(', ')}` : 'Google Calendar is already up to date';
}

/** Mirrors upcoming live sessions onto Google Calendar. Quiet on success unless `announce` is set. */
export async function syncSessionsToGoogleCalendar(announce = false): Promise<CalendarSyncResult | null> {
  const { data, error } = await supabase.functions.invoke('sync-sessions-to-google-calendar', { body: {} });
  if (error) {
    const details = error instanceof FunctionsHttpError ? await error.context.text() : error.message;
    console.error('Google Calendar sync failed:', details);
    toast.error('Google Calendar was not updated. Use "Sync Google Calendar" to try again.');
    return null;
  }
  if (announce) toast.success(calendarSyncSummary(data));
  return data as CalendarSyncResult;
}
