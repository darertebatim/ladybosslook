export interface AuditEmailEvent {
  event_type: string;
  recipient: string | null;
  occurred_at: string;
  /** Campaign tag of the email version this event belongs to. */
  campaign?: string | null;
}

/** Offer email versions; each is sent under its own campaign tag (see send-audit-offer/email.ts). */
export const AUDIT_OFFER_VERSIONS = [
  { key: 'v2', campaign: 'audit2027_offer_v2', label: 'Version 2 · short webinar follow-up' },
  { key: 'v1', campaign: 'audit2027_offer', label: 'Version 1 · long first email' },
] as const;
export type AuditOfferVersionKey = (typeof AUDIT_OFFER_VERSIONS)[number]['key'];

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

/**
 * The same funnel per email version. Someone who got several versions is counted as
 * "filled up" only for the last version they received before applying.
 */
export function summarizeAuditEmailStatsByVersion(
  events: AuditEmailEvent[],
  applications: AuditApplicationEvent[],
): Record<AuditOfferVersionKey, AuditEmailStats> {
  const perVersion = AUDIT_OFFER_VERSIONS.map((version) => ({
    key: version.key,
    events: events.filter((event) => event.campaign === version.campaign),
  }));
  // Every time a version went out to a person (a re-send adds a time); when the sent webhook
  // was missed, the first later event stands in for it.
  const sendTimes = perVersion.map(({ events: own }) => {
    const sent = new Map<string, number[]>();
    const firstSeen = new Map<string, number>();
    for (const event of own) {
      const who = emailKey(event.recipient);
      const at = Date.parse(event.occurred_at);
      if (!who || !Number.isFinite(at) || !SENT_EVENTS.has(event.event_type)) continue;
      firstSeen.set(who, Math.min(firstSeen.get(who) ?? at, at));
      if (event.event_type === 'sent') sent.set(who, [...(sent.get(who) ?? []), at]);
    }
    for (const [who, at] of firstSeen) if (!sent.has(who)) sent.set(who, [at]);
    return sent;
  });

  const credited = perVersion.map(() => [] as AuditApplicationEvent[]);
  for (const application of applications) {
    const who = emailKey(application.email);
    const submittedAt = Date.parse(application.submitted_at);
    if (!Number.isFinite(submittedAt)) continue;
    let best = -1;
    let bestAt = -Infinity;
    sendTimes.forEach((sent, index) => {
      for (const at of sent.get(who) ?? []) {
        if (at <= submittedAt && at > bestAt) {
          best = index;
          bestAt = at;
        }
      }
    });
    if (best >= 0) credited[best].push(application);
  }

  const result = {} as Record<AuditOfferVersionKey, AuditEmailStats>;
  perVersion.forEach(({ key, events: own }, index) => {
    result[key] = summarizeAuditEmailStats(own, credited[index]);
  });
  return result;
}
