import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.39.3";
import { Resend } from "https://esm.sh/resend@2.0.0";

const RESEND_API_KEY = Deno.env.get("RESEND_API_KEY");
const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

const resend = new Resend(RESEND_API_KEY);
const supabase = createClient(supabaseUrl, supabaseServiceKey);

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-timezone",
};

const GIFTS_URL = "https://ladybosslook.com/giftsalilotfivip";
// Support smart-link: opens the Rilo app support chat on mobile; on desktop
// it redirects to the web support chat (/dashboard/chat). Users can also
// simply reply to the email.
const SUPPORT_URL =
  "https://ladyboss.onelink.me/lt6v?af_xp=custom&pid=email_support&c=lead_email&deep_link_value=support&af_web_dp=https%3A%2F%2Fladybosslook.com%2Fdashboard%2Fchat";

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

function buildHtml(unsubscribeUrl: string, isPower = false, isIgFree = false): string {
  const GIFTS = isPower ? "https://ladybosslook.com/r/powerfree/giftsvip" : GIFTS_URL;
  const TOPIC = isPower ? "قدرت دو زبانه" : isIgFree ? "افزایش مشتری ۲۰۲۷" : "جذب مشتری با اینستاگرام ادز";
  const SIGN = isPower ? "راضیه لیدی‌باس" : "استاد علی لطفی";
  const btn = (label: string, url: string, bg: string) =>
    `<tr><td align="center" style="padding:6px 0;"><a href="${esc(url)}" style="display:inline-block;background:${bg};color:#ffffff;text-decoration:none;font-weight:700;font-size:16px;padding:14px 28px;border-radius:12px;">${esc(label)}</a></td></tr>`;

  return `<!DOCTYPE html>
<html dir="rtl">
  <head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
  <body dir="rtl" style="direction:rtl;text-align:right;margin:0;padding:0;background:#f6f6f7;font-family:Tahoma, 'Iranian Sans', Arial, sans-serif;">
    <span style="display:none;font-size:0;line-height:0;opacity:0;">هدایای ویژه وبینار ${TOPIC}</span>
    <table width="100%" cellpadding="0" cellspacing="0" style="background:#f6f6f7;padding:24px 12px;">
      <tr><td align="center">
        <table width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#ffffff;border-radius:16px;overflow:hidden;">
          <tr><td style="padding:28px 28px 8px;" dir="rtl">
            <h1 style="margin:0 0 18px;font-size:22px;line-height:1.5;color:#111;text-align:right;">🎁 هدایای ویژه وبینار</h1>
            <p style="margin:0 0 16px;font-size:16px;line-height:1.9;color:#333;text-align:right;">
              ممنون که در وبینار «${TOPIC}» همراه ما بودید! همان‌طور که قول داده بودیم، هدایای ویژه شما آماده است.
            </p>
            <p style="margin:0 0 16px;font-size:16px;line-height:1.9;color:#333;text-align:right;">
              برای دریافت هدایا روی دکمه زیر بزنید. اگر هم سؤالی داشتید، از طریق چت اپ ریلو در خدمت شما هستیم (یا همین ایمیل را جواب بدهید).
            </p>
          </td></tr>
          <tr><td style="padding:8px 28px 24px;"><table width="100%" cellpadding="0" cellspacing="0">
            ${btn("دریافت هدایا 🎁", GIFTS, "#EA5B2B")}
            ${btn("گفتگو در اپ ریلو 💬", SUPPORT_URL, "#EA5B2B")}
          </table></td></tr>
          <tr><td style="padding:4px 28px 24px;" dir="rtl">
            <div style="font-size:15px;line-height:1.8;color:#444;text-align:right;">
              با احترام،<br>${SIGN}<br>Rilo App (Ladybosslook LLC.)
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

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const { email, campaign } = await req.json();
    const isPower = campaign === "powerfree";
    const isIgFree = campaign === "igfreewebinar";
    const clean = typeof email === "string" ? email.trim().toLowerCase() : "";
    if (!clean || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean) || clean.length > 255) {
      return new Response(JSON.stringify({ error: "Invalid email" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const giftSource = isPower ? "powerfree_gifts" : "igads_gifts";
    // Only one gift email per address per campaign, so this public form
    // cannot be used to repeatedly email arbitrary addresses.
    const { data: prior } = await supabase
      .from("form_submissions")
      .select("id")
      .eq("email", clean)
      .eq("source", giftSource)
      .limit(1)
      .maybeSingle();
    if (prior) {
      return new Response(JSON.stringify({ ok: true, emailSent: false, alreadySent: true }), {
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Save email with server timestamp (created_at defaults to now()).
    const { error: dbError } = await supabase.from("form_submissions").insert({
      name: "",
      email: clean,
      city: "",
      phone: "",
      source: giftSource,
    });
    if (dbError) {
      console.warn("igads gifts insert error", dbError);
    }

    // Skip email if unsubscribed.
    const { data: unsub } = await supabase
      .from("email_unsubscribes")
      .select("email")
      .eq("email", clean)
      .maybeSingle();

    let emailSent = false;
    if (!unsub) {
      const unsubscribeUrl = `https://ladybosslook.com/unsubscribe?e=${encodeURIComponent(clean)}&t=${await unsubToken(clean)}`;
      const { error: sendError } = await resend.emails.send({
        from: isPower ? "Razie Ladyboss <support@ladybosslook.com>" : "Ali Lotfi <support@ladybosslook.com>",
        to: [clean],
        subject: isPower
          ? "🎁 هدایای ویژه وبینار قدرت دو زبانه"
          : isIgFree
            ? "🎁 هدایای ویژه وبینار افزایش مشتری ۲۰۲۷"
            : "🎁 هدایای ویژه وبینار اینستاگرام ادز",
        html: buildHtml(unsubscribeUrl, isPower, isIgFree),
        headers: {
          "List-Unsubscribe": `<${unsubscribeUrl}>`,
          "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
        },
      });
      if (sendError) {
        console.error("igads gifts email error", sendError);
      } else {
        emailSent = true;
      }
    }

    return new Response(JSON.stringify({ ok: true, emailSent }), {
      status: 200,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err) {
    console.error("send-igads-gifts error", err);
    return new Response(JSON.stringify({ error: "Unexpected error" }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
