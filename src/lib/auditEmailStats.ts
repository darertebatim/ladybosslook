export interface AuditEmailEvent {
  event_type: string;
  recipient: string | null;
  occurred_at: string;
}

export interface AuditApplicationEvent {
  email: string | null;
  submitted_at: string;
}

export interface AuditEmailStats {
  sent: number;
  delivered: number;
  opened: number;
  clicked: number;
  applications: number;
}

const emailKey = (value: string | null) => value?.trim().toLowerCase() || '';
// A downstream Resend event also proves the email was sent, even if its sent webhook was missed.
const SENT_EVENTS = new Set(['sent', 'delivered', 'opened', 'clicked', 'bounced', 'complained']);

/** Unique-recipient funnel for the Audit offer; only later applications count as conversions. */
export function summarizeAuditEmailStats(
  events: AuditEmailEvent[],
  applications: AuditApplicationEvent[],
): AuditEmailStats {
  const firstSentAt = new Map<string, number>();
  const delivered = new Set<string>();
  const opened = new Set<string>();
  const clicked = new Set<string>();

  for (const event of events) {
    const who = emailKey(event.recipient);
    const at = Date.parse(event.occurred_at);
    if (!who || !Number.isFinite(at)) continue;
    if (SENT_EVENTS.has(event.event_type)) {
      firstSentAt.set(who, Math.min(firstSentAt.get(who) ?? at, at));
    }
    if (event.event_type === 'delivered') delivered.add(who);
    if (event.event_type === 'opened') opened.add(who);
    if (event.event_type === 'clicked') clicked.add(who);
  }

  const applied = new Set<string>();
  for (const application of applications) {
    const who = emailKey(application.email);
    const submittedAt = Date.parse(application.submitted_at);
    const sentAt = firstSentAt.get(who);
    if (sentAt !== undefined && Number.isFinite(submittedAt) && submittedAt >= sentAt) {
      applied.add(who);
    }
  }

  return {
    sent: firstSentAt.size,
    delivered: delivered.size,
    opened: opened.size,
    clicked: clicked.size,
    applications: applied.size,
  };
}
