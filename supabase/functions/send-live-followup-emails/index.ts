// Sends the 2-email post-live sequence to verified live attendees (show-ups)
// of IG Ads (+3h/+24h) and IG Free (+2h/+24h). Runs hourly via pg_cron.
// Manual sends accept round_id, kind, optional testEmail; dry_run never sends or marks.
import { isInternalOrAdmin, deny } from "../_shared/caller-auth.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { registeredGiftEmails, webinarRoundKey, webinarRoundKeys } from "../_shared/webinar-campaign.ts";
import { liveFollowupsEnabled, followupDue, followupHours, liveGiftEmails, eligibleFollowupEmails, type LiveFollowupKind } from "../_shared/live-followup-policy.ts";
import { IGFREE_FOLLOWUPS, IGFREE_OFFER_URL, igFreeFollowupBody, igFreeWhatsAppUrl } from "../_shared/igfree-followup-emails.ts";
import { corsHeaders } from "npm:@supabase/supabase-js@2.120.0/cors";

const RESEND_API_KEY = Deno.env.get("RESEND_API_KEY");
const supabaseUrl = Deno.env.get("SUPABASE_URL") || "";
const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
const supabase = createClient(supabaseUrl, supabaseServiceKey);

const PROGRAM_URL = "https://ladybosslook.com/casigads";
const SUPPORT_URL =
  "https://ladyboss.onelink.me/lt6v?af_xp=custom&pid=email_support&c=live_followup&deep_link_value=support&af_web_dp=https%3A%2F%2Fladybosslook.com%2Fdashboard%2Fchat";
const FROM = "Ali Lotfi <support@ladybosslook.com>";
const KINDS = {
  "3h": {
    subject: "علی اینجاست — پیشنهاد ویژه برای تو که لایو بودی 🎯",
    preheader: "پیشنهاد ویژه دوره جذب مشتری با اینستاگرام ادز، فقط برای شرکت‌کنندگان لایو",
  },
  "24h": {
    subject: "⏳ آخرین فرصت: پیشنهاد وبینار تا چند ساعت دیگر بسته می‌شود",
    preheader: "پیشنهاد ویژه وبینار دیشب تا چند ساعت دیگر تمام می‌شود",
  },
} as const;

type Kind = LiveFollowupKind;

const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

async function unsubToken(email: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(supabaseServiceKey),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(email));
  return Array.from(new Uint8Array(sig))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("")
    .slice(0, 32);
}

function buildHtml(kind: Kind, unsubscribeUrl: string, topic: string, igFree = false, name = ""): string {
  const igKind = kind === "24h" ? "24h" : "2h";
  const legacyKind = kind === "24h" ? "24h" : "3h";
  const copy = igFree ? IGFREE_FOLLOWUPS[igKind] : KINDS[legacyKind];
  const btn = (label: string, url: string) =>
    `<tr><td align="center" style="padding:6px 0;"><a href="${esc(url)}" style="display:inline-block;background:#EA5B2B;color:#ffffff;text-decoration:none;font-weight:700;font-size:16px;padding:14px 28px;border-radius:12px;">${esc(label)}</a></td></tr>`;
  const p = (text: string) =>
    `<p style="margin:0 0 16px;font-size:16px;line-height:1.9;color:#333;text-align:right;">${text}</p>`;

  const body = igFree
    ? igFreeFollowupBody(igKind, p, name)
    : kind === "3h"
      ? [
          p("سلام! علی هستم 👋"),
          p(`اول ازت تشکر می‌کنم که امروز لایو وبینار «${topic}» بودی. انرژی جلسه فوق‌العاده بود و خوشحالم که تا آخر همراهم بودی.`),
          p("همون‌طور که توی جلسه گفتم، یک پیشنهاد ویژه فقط برای شرکت‌کنندگان لایو آماده کردم: <b>دوره جذب مشتری با اینستاگرام ادز</b> — جایی که قدم‌به‌قدم کنار هم کمپین‌هات رو می‌سازیم و راه می‌ندازیم."),
          p("این پیشنهاد فقط برای کسانیه که لایو بودن و <b>تا ۲۴ ساعت آینده</b> بازه. بعد از اون، ثبت‌نام با قیمت عادی و بدون بونوس‌های ویژه وبینار خواهد بود."),
          p("اگر سؤالی داری، همین ایمیل رو جواب بده یا توی چت اپ ریلو بهم پیام بده — خودم جواب می‌دم."),
        ]
      : [
          p("سلام دوباره! علی هستم 👋"),
          p(`دیروز توی وبینار «${topic}» بودی و دیدی که چطور می‌شه با تبلیغات اینستاگرام مشتری جذب کرد.`),
          p("فقط خواستم یادآوری کنم که <b>پیشنهاد ویژه شرکت‌کنندگان لایو تا چند ساعت دیگر بسته می‌شود.</b> بعد از اون دیگه قیمت ویژه و بونوس‌های وبینار در دسترس نخواهد بود."),
          p("اگر دیروز گفتی «بعداً تصمیم می‌گیرم» — اون «بعداً» همین الان‌ه 🙂"),
          p("سؤالی داری؟ همین ایمیل رو جواب بده یا توی چت اپ ریلو پیام بده."),
        ];

  return `<!DOCTYPE html>
<html dir="rtl">
  <head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
  <body dir="rtl" style="direction:rtl;text-align:right;margin:0;padding:0;background:#f6f6f7;font-family:Tahoma, 'Iranian Sans', Arial, sans-serif;">
    <span style="display:none;font-size:0;line-height:0;opacity:0;">${esc(copy.preheader)}</span>
    <table width="100%" cellpadding="0" cellspacing="0" style="background:#f6f6f7;padding:24px 12px;">
      <tr><td align="center">
        <table width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#ffffff;border-radius:16px;overflow:hidden;">
          <tr><td style="padding:28px 28px 8px;" dir="rtl">
            <h1 style="margin:0 0 18px;font-size:22px;line-height:1.5;color:#111;text-align:right;">${esc(copy.subject)}</h1>
            ${body.join("\n            ")}
          </td></tr>
          <tr><td style="padding:8px 28px 24px;"><table width="100%" cellpadding="0" cellspacing="0">
            ${igFree
              ? btn(igKind === "2h" ? "مشاهده جزئیات و ثبت‌نام دوره ۴ هفته‌ای 🚀" : "ورود به دوره ۴ هفته‌ای با پیشنهاد ویژه", IGFREE_OFFER_URL)
              : btn(kind === "3h" ? "ثبت‌نام در دوره جذب مشتری 🚀" : "ثبت‌نام قبل از بسته شدن پیشنهاد ⏳", PROGRAM_URL)}
            ${igFree ? btn(igKind === "2h" ? "پیام مستقیم به واتساپ علی لطفی 💬" : "صحبت درباره مانع شما در واتساپ 💬", igFreeWhatsAppUrl(igKind)) : btn("گفتگو با علی در اپ ریلو 💬", SUPPORT_URL)}
          </table></td></tr>
          <tr><td style="padding:4px 28px 24px;" dir="rtl">
            <div style="font-size:15px;line-height:1.8;color:#444;text-align:right;">
              با احترام،<br>علی لطفی<br>Rilo App (Ladybosslook LLC.)
            </div>
          </td></tr>
          <tr><td style="padding:16px 28px 28px;border-top:1px solid #eee;text-align:center;color:#8a8a8a;font-size:12px;line-height:1.7;">
            Rilo App (Ladybosslook LLC.)<br>
            <a href="${esc(unsubscribeUrl)}" style="color:#8a8a8a;">لغو اشتراک ایمیل‌ها</a>
          </td></tr>
        </table>
      </td></tr>
    </table>
  </body>
</html>`;
}

/** Gift-page submitters in the live window who registered for this exact round. */
async function collectLiveAttendees(roundId: string, sessionStart: Date, igFree = false): Promise<string[]> {
  const windowEnd = new Date(sessionStart.getTime() + 2 * 60 * 60 * 1000);
  const gifts = new Set<string>();
  for (let page = 0; page < 10; page++) {
    const { data, error } = await supabase
      .from("form_submissions")
      .select("email, submitted_at, round_id")
      .eq("source", "igads_gifts")
      .gte("submitted_at", sessionStart.toISOString())
      .lte("submitted_at", windowEnd.toISOString())
      .range(page * 1000, page * 1000 + 999);
    if (error) throw error;
    for (const email of liveGiftEmails(data || [], roundId, sessionStart.toISOString())) gifts.add(email);
    if (!data || data.length < 1000) break;
  }

  const registrations: string[] = [];
  const sources = igFree ? ["igfreewebinar_registration", "igfreewebinarali_registration"] : ["igads_registration", "aliagads_registration", "igadsfree_registration"];
  for (let page = 0; page < 10; page++) {
    const { data, error } = await supabase
      .from("form_submissions")
      .select("email")
      .eq("round_id", roundId)
      .in("source", sources)
      .range(page * 1000, page * 1000 + 999);
    if (error) throw error;
    for (const r of data || []) {
      const e = String(r.email || "").trim().toLowerCase();
      if (e) registrations.push(e);
    }
    if (!data || data.length < 1000) break;
  }
  return registeredGiftEmails(gifts, registrations);
}

async function collectUnsubscribed(): Promise<Set<string>> {
  const set = new Set<string>();
  for (let page = 0; page < 30; page++) {
    const { data, error } = await supabase
      .from("email_unsubscribes")
      .select("email")
      .range(page * 1000, page * 1000 + 999);
    if (error) throw error;
    for (const r of data || []) set.add(String(r.email || "").trim().toLowerCase());
    if (!data || data.length < 1000) break;
  }
  return set;
}

/** Everyone who already received this follow-up kind for this exact round. */
async function collectAlreadySent(kind: Kind, roundKeys: string[]): Promise<Set<string>> {
  const set = new Set<string>();
  for (let page = 0; page < 40; page++) {
    const { data, error } = await supabase
      .from("email_delivery_events")
      .select("recipient")
      .eq("tags->>campaign", "live_followup")
      .eq("tags->>kind", kind)
      .in("tags->>round", roundKeys)
      .in("event_type", ["sent", "delivered"])
      .range(page * 1000, page * 1000 + 999);
    if (error) throw error;
    for (const r of data || []) {
      const e = String(r.recipient || "").trim().toLowerCase();
      if (e) set.add(e);
    }
    if (!data || data.length < 1000) break;
  }
  return set;
}

/** Emails that already bought the Acquisition program — no point pitching them. */
async function collectBuyers(): Promise<Set<string>> {
  const set = new Set<string>();
  for (let page = 0; page < 20; page++) {
    const { data, error } = await supabase
      .from("orders")
      .select("email")
      .eq("program_slug", "casigads")
      .in("status", ["completed", "paid", "partially_refunded"])
      .range(page * 1000, page * 1000 + 999);
    if (error) throw error;
    for (const r of data || []) {
      const e = String(r.email || "").trim().toLowerCase();
      if (e) set.add(e);
    }
    if (!data || data.length < 1000) break;
  }
  return set;
}

async function sendBatch(payload: any[]): Promise<{ ids: (string | null)[] } | null> {
  for (let attempt = 0; attempt < 5; attempt++) {
    const res = await fetch("https://api.resend.com/emails/batch", {
      method: "POST",
      headers: { Authorization: `Bearer ${RESEND_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (res.status === 429) {
      await new Promise((r) => setTimeout(r, 1000 * (attempt + 1)));
      continue;
    }
    const json = await res.json().catch(() => null);
    if (!res.ok) {
      console.error("batch send failed:", res.status, JSON.stringify(json));
      if (res.status >= 500) {
        await new Promise((r) => setTimeout(r, 1000 * (attempt + 1)));
        continue;
      }
      return null;
    }
    return { ids: (json?.data ?? []).map((d: any) => d?.id ?? null) };
  }
  return null;
}

async function processRound(round: any, kind: Kind, testEmail?: string, dryRun = false) {
  // Also block manual/test requests before markers, recipient lookup or delivery.
  if (!liveFollowupsEnabled(round.program_slug)) {
    return { round: round.round_name, kind, recipients: 0, sent: 0, failed: 0, skipped: "Campaign follow-ups disabled" };
  }
  const sessionStart = new Date(round.first_session_date);
  const markerKey = `live_followup_${round.id}_${kind}`;
  const roundKey = webinarRoundKey(round);
  const topic = round.program_slug === "igfreewebinar"
    ? "وبینار رایگان افزایش مشتری ۲۰۲۷"
    : "جذب مشتری با اینستاگرام ادز";

  const igFree = round.program_slug === "igfreewebinar";
  if (igFree && followupHours(round.program_slug, kind) === null) {
    return { round: round.round_name, kind, skipped: "Legacy invitation kind disabled" };
  }
  const subject = igFree ? IGFREE_FOLLOWUPS[kind === "24h" ? "24h" : "2h"].subject : KINDS[kind === "24h" ? "24h" : "3h"].subject;
  let recipients = testEmail ? [testEmail.trim().toLowerCase()] : await collectLiveAttendees(round.id, sessionStart, igFree);
  if (!testEmail) {
    const [unsub, alreadySent, buyers] = await Promise.all([
      collectUnsubscribed(), collectAlreadySent(kind, webinarRoundKeys(round)), collectBuyers(),
    ]);
    recipients = eligibleFollowupEmails(recipients, unsub, alreadySent, buyers);
  }
  if (dryRun) return { round: round.round_name, kind, recipients: recipients.length, sent: 0, dry_run: true, due_at: new Date(sessionStart.getTime() + (followupHours(round.program_slug, kind) || 0) * 3600_000).toISOString(), subject, offer_url: igFree ? IGFREE_OFFER_URL : PROGRAM_URL };
  if (!recipients.length) return { round: round.round_name, kind, recipients: 0, sent: 0 };
  if (!testEmail) {
    const { data: marker, error: markerError } = await supabase.from("app_settings").select("id").eq("key", markerKey).maybeSingle();
    if (markerError) throw markerError;
    if (marker) return { round: round.round_name, kind, skipped: true };
    const { error } = await supabase.from("app_settings").insert({ key: markerKey, value: new Date().toISOString(), description: `Live follow-up ${kind} sent for round ${round.round_name}` });
    if (error?.code === "23505") return { round: round.round_name, kind, skipped: true };
    if (error) throw error;
  }
  const names = new Map<string, string>();
  if (igFree) {
    for (let page = 0; ; page++) {
      const { data, error } = await supabase.from("form_submissions").select("email, name").eq("round_id", round.id).in("source", ["igfreewebinar_registration", "igfreewebinarali_registration"]).order("submitted_at", { ascending: true }).range(page * 1000, page * 1000 + 999);
      if (error) throw error;
      for (const row of data || []) if (row.name) names.set(String(row.email || "").trim().toLowerCase(), row.name);
      if (!data || data.length < 1000) break;
    }
  }

  let sent = 0;
  let failed = 0;
  const batchSize = 100;
  for (let i = 0; i < recipients.length; i += batchSize) {
    const batch = recipients.slice(i, i + batchSize);
    const payload = await Promise.all(
      batch.map(async (email) => {
        const unsubscribeUrl = `https://ladybosslook.com/unsubscribe?e=${encodeURIComponent(email)}&t=${await unsubToken(email)}`;
        return {
          from: FROM,
          to: [email],
          subject,
          html: buildHtml(kind, unsubscribeUrl, topic, igFree, names.get(email)),
          reply_to: "support@ladybosslook.com",
          tags: [
            { name: "campaign", value: "live_followup" },
            { name: "kind", value: kind },
            { name: "round", value: roundKey },
          ],
          headers: {
            "List-Unsubscribe": `<${unsubscribeUrl}>`,
            "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
          },
        };
      }),
    );
    const result = await sendBatch(payload);
    if (!result) {
      failed += batch.length;
    } else {
      sent += batch.length;
      const logs = batch.map((email, idx) => ({
        recipient_email: email,
        status: "success",
        resend_id: result.ids[idx] ?? null,
      }));
      const { error: logErr } = await supabase.from("email_logs").insert(logs);
      if (logErr) console.error("log insert failed:", logErr.message);
    }
    if (i + batchSize < recipients.length) await new Promise((r) => setTimeout(r, 600));
  }

  console.log(`${kind} follow-up for round ${round.round_name}: sent=${sent} failed=${failed} of ${recipients.length}`);
  return { round: round.round_name, kind, recipients: recipients.length, sent, failed };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  try {
    if (!(await isInternalOrAdmin(req))) return deny(corsHeaders);
    if (!RESEND_API_KEY) throw new Error("Email service not configured");

    const body = await req.json().catch(() => ({}));
    if ((body.kind && !["2h", "3h", "24h"].includes(body.kind)) ||
      (body.round_id && (typeof body.round_id !== "string" || !/^[0-9a-f-]{36}$/i.test(body.round_id))) ||
      (body.testEmail && (typeof body.testEmail !== "string" || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(body.testEmail))) ||
      (body.dry_run !== undefined && typeof body.dry_run !== "boolean")) {
      return new Response(JSON.stringify({ error: "Invalid follow-up request" }), { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }
    const now = Date.now();

    let rounds: any[] = [];
    let kinds: Kind[] = ["3h", "24h"];

    if (body.round_id && body.kind) {
      // Manual send for a specific round + kind (admin).
      const { data, error } = await supabase
        .from("program_rounds")
        .select("id, round_name, round_number, first_session_date, program_slug")
        .eq("id", body.round_id)
        .single();
      if (error || !data) throw new Error("Round not found");
      rounds = [data];
      kinds = [body.kind as Kind];
    } else {
      // Auto mode: rounds whose live session started ~3h or ~24h ago.
      const windows: Record<"3h" | "24h", [number, number]> = {
        "3h": [2.5, 4.5],
        "24h": [23, 26],
      };
      for (const kind of kinds) {
        const [minH, maxH] = windows[kind === "24h" ? "24h" : "3h"];
        const { data, error } = await supabase
          .from("program_rounds")
          .select("id, round_name, round_number, first_session_date, program_slug")
          .eq("program_slug", "igadsfree")
          .gte("first_session_date", new Date(now - maxH * 3600_000).toISOString())
          .lte("first_session_date", new Date(now - minH * 3600_000).toISOString());
        if (error) throw error;
        for (const r of data || []) rounds.push({ ...r, _kind: kind });
      }
      const { data: igFreeRounds, error } = await supabase.from("program_rounds")
        .select("id, round_name, round_number, first_session_date, program_slug")
        .eq("program_slug", "igfreewebinar")
        .gte("first_session_date", new Date(now - 26 * 3600_000).toISOString())
        .lte("first_session_date", new Date(now - 2 * 3600_000).toISOString());
      if (error) throw error;
      for (const round of igFreeRounds || []) {
        for (const kind of ["2h", "24h"] as const) {
          if (followupDue(round.program_slug, kind, round.first_session_date, now)) rounds.push({ ...round, _kind: kind });
        }
      }
    }

    const results = [];
    for (const round of rounds) {
      const roundKinds = body.round_id ? kinds : [round._kind as Kind];
      for (const kind of roundKinds) {
        results.push(await processRound(round, kind, body.testEmail, body.dry_run === true));
      }
    }

    return new Response(JSON.stringify({ success: true, results }), {
      status: 200,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error: any) {
    console.error("send-live-followup-emails error:", error);
    return new Response(JSON.stringify({ error: error?.message || "Failed" }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
