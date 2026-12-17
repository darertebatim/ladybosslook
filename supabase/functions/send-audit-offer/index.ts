// Audit 2027 offer email, sent from Lead Center to one campaign's sign-ups (optionally one round).
// Skips Customer Acquisition buyers (with every linked email), people who already applied,
// unsubscribed addresses and, unless `resend` is set, anyone who already got this email.
//
// Every request may carry `version` ("v1" long first email, "v2" short webinar follow-up). Each
// version is tagged, de-duplicated and measured on its own; `skip_other_versions` also leaves
// out people who already got a different version.
//
// POST { sources, round_id?, dry_run: true }  -> counts + rounds, nothing sent
// POST { sources, test_email }                -> one test copy
// POST { sources, round_id?, resend? }        -> real send
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.39.3";
import { z } from "npm:zod@3.23.8";
import { buildUnsubUrl, unsubHeaders, appendUnsubFooter, fetchUnsubscribed } from "../_shared/unsubscribe.ts";
import { isInternalOrAdmin, deny } from "../_shared/caller-auth.ts";
import { buyerEmails, greetingName, isSendableEmail, norm, offerLink, selectRecipients } from "./audience.ts";
import { OFFER_VERSIONS, type OfferVersion } from "./email.ts";

const RESEND_API_KEY = Deno.env.get("RESEND_API_KEY");
const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

const FROM = "Ali Lotfi <ali@ladybosslook.com>";
const APPLICATION_SOURCE = "audit2027_application";
const BUYER_PROGRAM = "casigads";
const BUYER_ORDER_STATUSES = ["completed", "paid", "partially_refunded"];

const BodySchema = z.object({
  sources: z.array(z.string().regex(/^[a-z0-9_]{3,60}$/)).min(1).max(12),
  round_id: z.string().uuid().nullish(),
  dry_run: z.boolean().optional(),
  resend: z.boolean().optional(),
  // Defaults to the first email so an older open page keeps sending what it shows.
  version: z.enum(["v1", "v2"]).default("v1"),
  skip_other_versions: z.boolean().optional(),
  test_email: z.string().trim().toLowerCase().email().max(254).optional(),
});

async function paged(build: (from: number) => any): Promise<any[]> {
  const out: any[] = [];
  for (let p = 0; p < 60; p++) {
    const { data, error } = await build(p * 1000);
    if (error) throw error;
    out.push(...(data || []));
    if (!data || data.length < 1000) break;
  }
  return out;
}

async function inChunks(values: string[], run: (chunk: string[]) => any): Promise<any[]> {
  const out: any[] = [];
  for (let i = 0; i < values.length; i += 200) {
    const { data, error } = await run(values.slice(i, i + 200));
    if (error) throw error;
    out.push(...(data || []));
  }
  return out;
}

async function collectBuyers(): Promise<Set<string>> {
  const [orders, enrollments, aliases] = await Promise.all([
    paged((f) => supabase.from("orders").select("email, user_id").eq("program_slug", BUYER_PROGRAM)
      .in("status", BUYER_ORDER_STATUSES).order("id").range(f, f + 999)),
    paged((f) => supabase.from("course_enrollments").select("user_id").eq("program_slug", BUYER_PROGRAM)
      .eq("status", "active").order("id").range(f, f + 999)),
    paged((f) => supabase.from("account_email_aliases").select("primary_user_id, email").order("id").range(f, f + 999)),
  ]);
  const enrolledIds = [...new Set(enrollments.map((r) => r.user_id).filter(Boolean))] as string[];
  const orderEmails = [...new Set(orders.map((o) => norm(o.email)).filter(Boolean))];
  const ids = new Set<string>([...enrolledIds, ...orders.map((o) => o.user_id).filter(Boolean)]);
  for (const a of aliases) if (a.primary_user_id && orderEmails.includes(norm(a.email))) ids.add(a.primary_user_id);
  const [byEmail, byId] = await Promise.all([
    inChunks(orderEmails, (c) => supabase.from("profiles").select("id, email").in("email", c)),
    inChunks([...ids], (c) => supabase.from("profiles").select("id, email").in("id", c)),
  ]);
  // Second pass: accounts found through the paying email also bring their own aliases.
  return buyerEmails(orders, enrolledIds, [...byEmail, ...byId], aliases);
}

async function sendBatch(payload: any[]): Promise<(string | null)[] | null> {
  for (let attempt = 0; attempt < 5; attempt++) {
    const res = await fetch("https://api.resend.com/emails/batch", {
      method: "POST",
      headers: { Authorization: `Bearer ${RESEND_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (res.status === 429 || res.status >= 500) { await new Promise((r) => setTimeout(r, 1000 * (attempt + 1))); continue; }
    const json = await res.json().catch(() => null);
    if (!res.ok) { console.error("batch failed", res.status, JSON.stringify(json)); return null; }
    return (json?.data ?? []).map((d: any) => d?.id ?? null);
  }
  return null;
}

async function message(email: string, isTest: boolean, version: OfferVersion, name = "") {
  const unsub = await buildUnsubUrl(email);
  const v = OFFER_VERSIONS[version];
  return {
    from: FROM, to: [email], subject: v.subject, reply_to: "support@ladybosslook.com",
    html: appendUnsubFooter(v.build(offerLink(email), name), unsub), headers: unsubHeaders(unsub),
    tags: [{ name: "campaign", value: isTest ? `${v.campaign}_test` : v.campaign }],
  };
}

const json = (b: unknown, status = 200) =>
  new Response(JSON.stringify(b), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  try {
    if (!(await isInternalOrAdmin(req))) return deny(corsHeaders);
    const parsed = BodySchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return json({ error: parsed.error.flatten().fieldErrors }, 400);
    const { sources, round_id, dry_run, resend, test_email, version, skip_other_versions } = parsed.data;
    const CAMPAIGN = OFFER_VERSIONS[version].campaign;
    const SUBJECT = OFFER_VERSIONS[version].subject;
    // With `skip_other_versions`, a person who got any version counts as already emailed.
    const sentCampaigns = skip_other_versions ? Object.values(OFFER_VERSIONS).map((v) => v.campaign) : [CAMPAIGN];
    if (!dry_run && !RESEND_API_KEY) throw new Error("RESEND_API_KEY missing");

    if (test_email) {
      const ids = await sendBatch([await message(test_email, true, version)]);
      return json({ test: true, sent: ids ? 1 : 0, failed: ids ? 0 : 1 });
    }

    const signups = await paged((f) => supabase.from("form_submissions").select("email, round_id, name")
      .in("source", sources).order("id").range(f, f + 999));
    const candidates = signups.filter((r) => !round_id || r.round_id === round_id).map((r) => r.email);
    const unique = [...new Set(candidates.map(norm).filter(Boolean))];
    // Greeting name: any of the person's sign-ups that carries a usable one.
    const names = new Map<string, string>();
    for (const r of signups) { const n = greetingName(r.name); if (n) names.set(norm(r.email), n); }

    const [buyers, applied, unsubscribed, sentRows] = await Promise.all([
      collectBuyers(),
      paged((f) => supabase.from("form_submissions").select("email").eq("source", APPLICATION_SOURCE).order("id").range(f, f + 999)),
      fetchUnsubscribed(supabase, unique.filter(isSendableEmail)),
      paged((f) => supabase.from("email_delivery_events").select("recipient, tags")
        .in("tags->>campaign", sentCampaigns).in("event_type", ["queued", "sent", "delivered"]).order("id").range(f, f + 999)),
    ]);
    const { recipients, counts } = selectRecipients(unique, {
      buyers,
      applied: new Set(applied.map((r) => norm(r.email))),
      unsubscribed,
      // `resend` re-sends this version only; it never overrides the other-version skip.
      sent: new Set(sentRows.filter((r: any) => !(resend && r.tags?.campaign === CAMPAIGN)).map((r: any) => norm(r.recipient))),
    });

    if (dry_run) {
      const perRound = new Map<string, Set<string>>();
      for (const r of signups) {
        if (!r.round_id || !norm(r.email).includes("@")) continue;
        if (!perRound.has(r.round_id)) perRound.set(r.round_id, new Set());
        perRound.get(r.round_id)!.add(norm(r.email));
      }
      const roundRows = await inChunks([...perRound.keys()], (c) =>
        supabase.from("program_rounds").select("id, round_name, round_number, first_session_date").in("id", c));
      const rounds = roundRows
        .map((r) => ({ id: r.id, name: r.round_name, number: r.round_number, date: r.first_session_date, signups: perRound.get(r.id)?.size ?? 0 }))
        .sort((a, b) => String(b.date || "").localeCompare(String(a.date || "")));
      return json({ dry_run: true, ...counts, rounds });
    }

    let sent = 0, failed = 0;
    const runDay = new Date().toISOString().slice(0, 10);
    for (let i = 0; i < recipients.length; i += 100) {
      const batch = recipients.slice(i, i + 100);
      // Claim each person before sending: the claim is unique per address, so an overlapping
      // or repeated run gets nothing back for people another run already took.
      const claimKey = (e: string) => `${CAMPAIGN}:${e}${resend ? `:${runDay}` : ""}`;
      const { data: claimedRows, error: claimError } = await supabase.from("email_delivery_events").upsert(
        batch.map((e) => ({ resend_email_id: claimKey(e), event_type: "queued", recipient: e, subject: SUBJECT, tags: { campaign: CAMPAIGN }, occurred_at: new Date().toISOString() })),
        { onConflict: "resend_email_id,event_type", ignoreDuplicates: true },
      ).select("recipient");
      if (claimError) throw claimError;
      let claimed = (claimedRows || []).map((r: any) => norm(r.recipient));
      if (skip_other_versions && claimed.length) {
        // Another version's run may have taken these people since the count: give them back.
        const others = sentCampaigns.filter((c) => c !== CAMPAIGN);
        const { data: taken, error: takenError } = await supabase.from("email_delivery_events").select("recipient")
          .in("tags->>campaign", others).in("event_type", ["queued", "sent", "delivered"]).in("recipient", claimed);
        if (takenError) throw takenError;
        const lost = new Set((taken || []).map((r: any) => norm(r.recipient)));
        if (lost.size) {
          await supabase.from("email_delivery_events").delete().eq("event_type", "queued").in("resend_email_id", [...lost].map(claimKey));
          claimed = claimed.filter((e) => !lost.has(e));
        }
      }
      if (!claimed.length) continue;
      const ids = await sendBatch(await Promise.all(claimed.map((e) => message(e, false, version, names.get(e) || ""))));
      if (!ids) {
        failed += claimed.length;
        // Release the claims so these people can be retried.
        await supabase.from("email_delivery_events").delete().eq("event_type", "queued").in("resend_email_id", claimed.map(claimKey));
      } else {
        sent += claimed.length;
        await supabase.from("email_logs").insert(claimed.map((e, idx) => ({ recipient_email: e, status: "success", resend_id: ids[idx] ?? null })));
      }
      if (i + 100 < recipients.length) await new Promise((r) => setTimeout(r, 600));
    }
    console.log(`${CAMPAIGN}: sent=${sent} failed=${failed} of ${recipients.length}`);
    return json({ ...counts, sent, failed });
  } catch (e: any) {
    console.error("send-audit-offer error", e);
    return json({ error: e?.message || "Failed" }, 500);
  }
});
