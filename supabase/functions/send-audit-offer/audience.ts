// Who receives the Audit 2027 offer email. Pure helpers so the rules are testable.

export const norm = (e: unknown) => String(e ?? "").trim().toLowerCase();

const RESERVED_DOMAINS = new Set(["example.com", "example.net", "example.org"]);

/** Resend rejects placeholder domains, and one bad address can reject a whole batch. */
export function isSendableEmail(value: unknown): boolean {
  const email = norm(value);
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return false;
  const domain = email.slice(email.lastIndexOf("@") + 1);
  return !RESERVED_DOMAINS.has(domain) && !/(?:^|\.)(?:invalid|test|localhost)$/.test(domain);
}

export interface OrderRow { email: string | null; user_id: string | null }
export interface ProfileRow { id: string; email: string | null }
export interface AliasRow { primary_user_id: string | null; email: string | null }

/**
 * Every address belonging to a Customer Acquisition buyer: the email they paid or
 * enrolled with, their account email, and every email merged into that account.
 */
export function buyerEmails(
  orders: OrderRow[],
  enrolledUserIds: string[],
  profiles: ProfileRow[],
  aliases: AliasRow[],
): Set<string> {
  const emails = new Set<string>();
  const ids = new Set<string>(enrolledUserIds.filter(Boolean));
  for (const o of orders) {
    if (norm(o.email)) emails.add(norm(o.email));
    if (o.user_id) ids.add(o.user_id);
  }
  // A purchase made with a secondary address still identifies the whole account.
  for (const p of profiles) if (emails.has(norm(p.email))) ids.add(p.id);
  for (const a of aliases) if (a.primary_user_id && emails.has(norm(a.email))) ids.add(a.primary_user_id);
  for (const p of profiles) if (ids.has(p.id) && norm(p.email)) emails.add(norm(p.email));
  for (const a of aliases) if (a.primary_user_id && ids.has(a.primary_user_id) && norm(a.email)) emails.add(norm(a.email));
  return emails;
}

export interface AudienceCounts {
  total: number;
  invalid: number;
  buyers: number;
  applied: number;
  unsubscribed: number;
  already_sent: number;
  recipients: number;
}

/** Applies the exclusions in a fixed order so each skipped person is counted once. */
export function selectRecipients(
  candidates: string[],
  skip: { buyers: Set<string>; applied: Set<string>; unsubscribed: Set<string>; sent: Set<string> },
): { recipients: string[]; counts: AudienceCounts } {
  const unique = [...new Set(candidates.map(norm).filter(Boolean))];
  const counts: AudienceCounts = { total: unique.length, invalid: 0, buyers: 0, applied: 0, unsubscribed: 0, already_sent: 0, recipients: 0 };
  const recipients: string[] = [];
  for (const e of unique) {
    if (!isSendableEmail(e)) counts.invalid++;
    else if (skip.buyers.has(e)) counts.buyers++;
    else if (skip.applied.has(e)) counts.applied++;
    else if (skip.unsubscribed.has(e)) counts.unsubscribed++;
    else if (skip.sent.has(e)) counts.already_sent++;
    else recipients.push(e);
  }
  counts.recipients = recipients.length;
  return { recipients, counts };
}

/** Landing-page link that opens the form with this person's email already filled in. */
export function offerLink(email: string): string {
  const bytes = new TextEncoder().encode(norm(email));
  const b64 = btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  return `https://ladybosslook.com/l/audit2027?e=${b64}`;
}

/** First name for the greeting, or "" when the saved name is not safe to print as one. */
export function greetingName(value: unknown): string {
  const first = String(value ?? "").trim().split(/\s+/)[0] ?? "";
  if (first.length < 2 || first.length > 20 || /[0-9@/\\<>&"'.:_]/.test(first)) return "";
  return first;
}
