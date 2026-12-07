import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.39.3";
import { Resend } from "https://esm.sh/resend@2.0.0";
import { buildUnsubUrl, unsubHeaders, appendUnsubFooter, fetchUnsubscribed } from "../_shared/unsubscribe.ts";
import { PICK_SOURCES, signPick, laDay } from "../_shared/pick-session.ts";

const DELAY_MIN = 30; // give people time to finish on the page first
const FN_BASE = `${Deno.env.get("SUPABASE_URL")}/functions/v1/pick-webinar-session`;

const json = (b: unknown, status = 200) =>
  new Response(JSON.stringify(b), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

function fmt(iso: string, tz: string, opts: Intl.DateTimeFormatOptions) {
  return new Intl.DateTimeFormat("en-US", { timeZone: tz, ...opts }).format(new Date(iso));
}

function buildHtml(rounds: { start: string; link: string }[], tz: string) {
  const day = fmt(rounds[0].start, "America/Los_Angeles", { weekday: "long", month: "long", day: "numeric" });
  const buttons = rounds.map((r, i) => {
    const la = fmt(r.start, "America/Los_Angeles", { hour: "numeric", minute: "2-digit" });
    const local = fmt(r.start, tz, { hour: "numeric", minute: "2-digit", timeZoneName: "short" });
    return `<a href="${r.link}" style="display:block;margin:12px 0;padding:16px;border-radius:14px;background:#f97316;color:#ffffff;text-decoration:none;text-align:center;font-weight:700;font-size:17px">
      سانس ${i + 1} · Session ${i + 1}<br><span style="font-size:20px">${la} PST (LA)</span><br><span style="font-size:13px;font-weight:400">Your local time: ${local}</span></a>`;
  }).join("");
  return `<!doctype html><html><body style="margin:0;background:#fff7f0;font-family:Tahoma,Arial,sans-serif">
  <div style="max-width:520px;margin:0 auto;padding:28px 20px;color:#111;direction:rtl;text-align:right;line-height:1.9">
    <p style="font-size:17px">سلام 🌸</p>
    <p>ایمیلت برای وبینار رایگان <b>«افزایش مشتری ۲۰۲۷»</b> ثبت شد، ولی هنوز سانس خودت رو انتخاب نکردی.</p>
    <p>وبینار روز <b dir="ltr">${day}</b> در دو سانس برگزار میشه. فقط روی سانسی که برات راحت‌تره بزن تا جات قطعی بشه و لینک جلسه برات ارسال بشه 👇</p>
    ${buttons}
    <p style="font-size:14px">⚠️ وبینار فقط به صورت زنده برگزار میشه و ضبط شده‌اش ارسال نمیشه.</p>
    <p>منتظرت هستم،<br><b>علی لطفی</b></p>
  </div></body></html>`;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  const body = await req.json().catch(() => ({}));
  const dryRun = body?.dryRun === true;
  const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const resend = new Resend(Deno.env.get("RESEND_API_KEY"));
  const now = Date.now();

  const { data: rounds } = await supabase.from("program_rounds").select("id, first_session_date")
    .eq("program_slug", "igfreewebinar").eq("status", "active").gt("first_session_date", new Date(now).toISOString())
    .order("first_session_date");
  const byDay = new Map<string, { id: string; first_session_date: string }[]>();
  for (const r of rounds ?? []) {
    const d = laDay(r.first_session_date);
    byDay.set(d, [...(byDay.get(d) ?? []), r]);
  }
  const roundDay = new Map<string, string>();
  for (const [d, rs] of byDay) if (rs.length > 1) for (const r of rs) roundDay.set(r.id, d);
  if (!roundDay.size) return json({ ok: true, sent: 0, note: "no multi-session day" });

  const sources = Object.keys(PICK_SOURCES);
  const { data: rows, error } = await supabase.from("form_submissions")
    .select("id, email, source, round_id, timezone, meta, submitted_at")
    .in("source", sources).in("round_id", [...roundDay.keys()])
    .order("submitted_at", { ascending: false }).limit(5000);
  if (error) return json({ ok: false, error: String(error) }, 500);

  // Per email + webinar day: skip anyone who picked a session in any row or was already reminded.
  const groups = new Map<string, any[]>();
  for (const r of rows ?? []) {
    const k = `${r.email.toLowerCase()}|${roundDay.get(r.round_id)}`;
    groups.set(k, [...(groups.get(k) ?? []), r]);
  }
  const targets: { email: string; day: string; latest: any; rows: any[] }[] = [];
  for (const [k, rs] of groups) {
    const done = rs.some((r) => r.meta?.signup_step !== "email" || r.meta?.pick_reminder_sent_at);
    const latest = rs[0];
    if (done || now - Date.parse(latest.submitted_at) < DELAY_MIN * 60_000) continue;
    const [email, day] = k.split("|");
    targets.push({ email, day, latest, rows: rs });
  }
  const unsub = await fetchUnsubscribed(supabase, targets.map((t) => t.email));
  const list = targets.filter((t) => !unsub.has(t.email));
  if (dryRun) return json({ ok: true, dryRun: true, count: list.length });

  let sent = 0;
  for (const t of list) {
    const dayRounds = byDay.get(t.day)!;
    const opts = await Promise.all(dayRounds.map(async (r) => ({
      start: r.first_session_date,
      link: `${FN_BASE}?id=${t.latest.id}&round=${r.id}&sig=${await signPick(t.latest.id, r.id)}`,
    })));
    let tz = t.latest.timezone || "America/Los_Angeles";
    try { new Intl.DateTimeFormat("en-US", { timeZone: tz }); } catch { tz = "America/Los_Angeles"; }
    const unsubUrl = await buildUnsubUrl(t.email);
    const { error: sendErr } = await resend.emails.send({
      from: "Ali Lotfi - Ladyboss Academy <hi@ladybosslook.com>",
      to: [t.email],
      subject: "سانس وبینارت رو انتخاب نکردی ⏰ (یک کلیک تا رزرو جات)",
      html: appendUnsubFooter(buildHtml(opts, tz), unsubUrl),
      headers: unsubHeaders(unsubUrl),
    });
    if (sendErr) { console.error("send failed", t.email, sendErr); continue; }
    sent++;
    const stamp = new Date().toISOString();
    for (const r of t.rows) {
      await supabase.from("form_submissions").update({ meta: { ...(r.meta ?? {}), pick_reminder_sent_at: stamp } }).eq("id", r.id);
    }
  }
  return json({ ok: true, sent, candidates: list.length });
});
