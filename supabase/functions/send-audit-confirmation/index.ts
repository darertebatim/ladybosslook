// Confirmation email for a new /l/audit2027 application: recap + next step (WhatsApp).
// Public endpoint (the applicant is not signed in), so it takes only an email address,
// builds the message from the application already saved in the database, and sends at
// most once per application submitted in the last 30 minutes.
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.39.3";
import { z } from "npm:zod@3.23.8";
import { buildUnsubUrl, unsubHeaders, appendUnsubFooter } from "../_shared/unsubscribe.ts";
import { escapeHtml, maskEmail } from "../_shared/caller-auth.ts";
import { bottleneckText } from "./labels.ts";

const RESEND_API_KEY = Deno.env.get("RESEND_API_KEY");
const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

const SOURCE = "audit2027_application";
const WHATSAPP = "16265028538";
const THANK_YOU_URL = "https://ladybosslook.com/l/audit2027/thankyou?done=1";
const SUBJECT = "درخواست مشاوره آنالیز شما ثبت شد ✅ قدم بعدی: واتس‌اپ";

const BodySchema = z.object({ email: z.string().trim().toLowerCase().email().max(254) });
const clip = (v: unknown, max: number) => String(v ?? "").trim().slice(0, max);

const json = (b: unknown, status = 200) =>
  new Response(JSON.stringify(b), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

function buildHtml(a: { name: string; business: string; bottleneck: string; question: string }, whatsappUrl: string): string {
  const row = (label: string, value: string) => value
    ? `<p style="margin:0 0 10px;"><strong>${label}</strong><br/>${escapeHtml(value).replace(/\n/g, "<br/>")}</p>` : "";
  return `<!DOCTYPE html><html dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;background:#f6f6f7;font-family:Tahoma,Arial,sans-serif;">
<span style="display:none;font-size:0;line-height:0;opacity:0;">درخواست شما به دست علی لطفی رسید. برای هماهنگی، پیام واتس‌اپ رو بفرستید.</span>
<div style="max-width:600px;margin:0 auto;padding:24px 12px;">
<div dir="rtl" style="background:#fff;border-radius:16px;padding:28px 24px;font-size:16px;line-height:1.95;color:#222;text-align:right;">
<h1 style="margin:0 0 14px;font-size:21px;line-height:1.6;color:#111;">درخواست شما ثبت شد ✅</h1>
<p style="margin:0 0 14px;">سلام ${escapeHtml(a.name)}، علی لطفی هستم.</p>
<p style="margin:0 0 14px;">ممنون که درباره بیزینستون گفتید. درخواست شما برای <strong>مشاوره آنالیز ۳۰ دقیقه‌ای رایگان</strong> به دستم رسید.</p>
<div style="background:#fff7ed;border:1px solid #fed7aa;border-radius:12px;padding:14px 16px;margin:0 0 18px;font-size:15px;">
<p style="margin:0 0 10px;font-weight:bold;color:#111;">خلاصه درخواست شما</p>
${row("بیزینس:", a.business)}${row("موانع رشد برای ۲۰۲۷:", a.bottleneck)}${row("سؤال اصلی شما برای جلسه:", a.question)}
</div>
<h2 style="margin:0 0 8px;font-size:18px;color:#111;">قدم بعدی: پیام واتس‌اپ رو بفرستید</h2>
<p style="margin:0 0 14px;">اگر هنوز پیام واتس‌اپ رو نفرستادید، روی دکمه زیر بزنید و پیام آماده رو ارسال کنید. اگر انتخاب بشید، زمان جلسه رو همون‌جا هماهنگ می‌کنیم.</p>
<div style="text-align:center;margin:18px 0;">
<a href="${escapeHtml(whatsappUrl)}" style="display:inline-block;background:#EA5B2B;color:#fff;text-decoration:none;font-weight:bold;font-size:17px;padding:14px 30px;border-radius:12px;">ادامه در واتس‌اپ</a>
</div>
<p style="margin:0 0 14px;font-size:15px;">این هفته <strong>۸ بیزینس</strong> برای جلسه رایگان انتخاب میشن. ثبت درخواست به معنی رزرو قطعی جلسه نیست. همه درخواست‌ها رو شخصاً بررسی می‌کنم.</p>
<p style="margin:0 0 14px;font-size:14px;text-align:center;"><a href="${THANK_YOU_URL}" style="color:#EA5B2B;">صفحه تأیید درخواست شما</a></p>
<p style="margin:20px 0 0;">ارادتمند،<br/><strong>علی لطفی</strong></p>
</div></div></body></html>`;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  try {
    const parsed = BodySchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return json({ error: parsed.error.flatten().fieldErrors }, 400);
    const { email } = parsed.data;
    if (!RESEND_API_KEY) throw new Error("RESEND_API_KEY missing");

    const since = new Date(Date.now() - 30 * 60_000).toISOString();
    const { data: rows, error } = await supabase.from("form_submissions").select("id, name, meta")
      .eq("source", SOURCE).eq("email", email).gte("submitted_at", since)
      .order("submitted_at", { ascending: false }).limit(1);
    if (error) throw error;
    const row = rows?.[0];
    // One confirmation per address per day, however many applications are saved for it.
    const dayAgo = new Date(Date.now() - 24 * 60 * 60_000).toISOString();
    const { data: recent, error: recentError } = await supabase.from("form_submissions").select("id")
      .eq("source", SOURCE).eq("email", email).gte("submitted_at", dayAgo).not("meta->>confirmation_sent_at", "is", null).limit(1);
    if (recentError) throw recentError;
    if (recent?.length) return json({ ok: true });
    // Same answer whether or not an application exists, so the endpoint reveals nothing.
    if (!row || row.meta?.confirmation_sent_at) return json({ ok: true });

    const { data: unsub } = await supabase.from("email_unsubscribes").select("email").eq("email", email).maybeSingle();
    if (unsub) return json({ ok: true });

    // Claim the application first so two quick calls cannot both send.
    const { data: claimed, error: claimError } = await supabase.from("form_submissions")
      .update({ meta: { ...(row.meta || {}), confirmation_sent_at: new Date().toISOString() } })
      .eq("id", row.id).is("meta->>confirmation_sent_at", null).select("id");
    if (claimError) throw claimError;
    if (!claimed?.length) return json({ ok: true });

    const a = {
      name: clip(row.name, 100),
      business: clip(row.meta?.business, 150),
      bottleneck: bottleneckText(row.meta?.bottleneck_choices),
      question: clip(row.meta?.mainQuestion, 600),
    };
    const whatsappText = [
      "سلام استاد علی، درخواست مشاوره آنالیز ۳۰ دقیقه‌ای بیزینسم رو ثبت کردم.",
      [`👤 نام: ${a.name}`, `🏢 بیزینس: ${a.business}`, `📧 ایمیل: ${email}`].join("\n"),
      "ممنون میشم اگر انتخاب شدم، زمان جلسه رو هماهنگ کنیم 🌺",
    ].join("\n\n");
    const whatsappUrl = `https://wa.me/${WHATSAPP}?text=${encodeURIComponent(whatsappText)}`;
    const unsubUrl = await buildUnsubUrl(email);

    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${RESEND_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from: "Ali Lotfi <ali@ladybosslook.com>", to: [email], subject: SUBJECT, reply_to: "support@ladybosslook.com",
        html: appendUnsubFooter(buildHtml(a, whatsappUrl), unsubUrl), headers: unsubHeaders(unsubUrl),
        tags: [{ name: "campaign", value: "audit2027_confirmation" }],
      }),
    });
    if (!res.ok) console.error("audit confirmation send failed", res.status, await res.text(), maskEmail(email));
    return json({ ok: true });
  } catch (e: any) {
    console.error("send-audit-confirmation error", e);
    return json({ error: "Unexpected error" }, 500);
  }
});
