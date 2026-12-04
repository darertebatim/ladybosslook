/** IG Free's direct Acquisition offer is enabled; old Start Ads invites are gone. */
export function liveFollowupsEnabled(programSlug: string): boolean {
  return ["igfreewebinar", "igadsfree", "startads", "powerfree"].includes(programSlug);
}

export type LiveFollowupKind = "2h" | "3h" | "24h";

export function followupHours(programSlug: string, kind: LiveFollowupKind): number | null {
  if (kind === "24h") return 24;
  if (programSlug === "igfreewebinar") return kind === "2h" ? 2 : null;
  return kind === "3h" ? 3 : null;
}

export function followupDue(programSlug: string, kind: LiveFollowupKind, start: string, now: number): boolean {
  const hours = followupHours(programSlug, kind);
  if (hours === null) return false;
  const elapsed = now - Date.parse(start);
  return elapsed >= hours * 3600_000 && elapsed < (hours + 2) * 3600_000;
}

/** Gift records with explicit round IDs must never leak into another session. */
export function liveGiftEmails(
  gifts: { email: string | null; round_id: string | null; submitted_at: string | null }[],
  roundId: string,
  sessionStart: string,
): string[] {
  const start = Date.parse(sessionStart);
  return gifts.filter((gift) => {
    const at = Date.parse(gift.submitted_at || "");
    return (!gift.round_id || gift.round_id === roundId) && at >= start && at <= start + 2 * 3600_000;
  }).map((gift) => (gift.email || "").trim().toLowerCase()).filter(Boolean);
}

export function eligibleFollowupEmails(attendees: string[], unsubscribed: Set<string>, sent: Set<string>, buyers: Set<string>): string[] {
  return [...new Set(attendees.map((email) => email.trim().toLowerCase()))]
    .filter((email) => email && !unsubscribed.has(email) && !sent.has(email) && !buyers.has(email));
}