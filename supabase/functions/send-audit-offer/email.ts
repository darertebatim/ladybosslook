// Approved Persian copy for the Audit 2027 offer email.
export const SUBJECT = "مشاوره آنالیز بیزینس شما برای سال ۲۰۲۷ (پذیرش محدود)";
export const PREVIEW = "یک جلسه ۳۰ دقیقه‌ای ۱-به-۱ و رایگان با علی لطفی — این هفته برای ۸ بیزینس";

const P = (t: string) => `<p style="margin:0 0 14px;">${t}</p>`;
const H = (t: string) => `<h2 style="margin:26px 0 10px;font-size:18px;line-height:1.7;color:#111;">${t}</h2>`;
const LI = (t: string) => `<li style="margin:0 0 10px;">${t}</li>`;
const UL = (items: string[]) => `<ul style="margin:0 0 14px;padding:0 20px 0 0;">${items.map(LI).join("")}</ul>`;

export function buildOfferHtml(link: string): string {
  const button = `<div style="text-align:center;margin:22px 0;">
<a href="${link}" style="display:inline-block;background:#EA5B2B;color:#fff;text-decoration:none;font-weight:bold;font-size:17px;padding:14px 30px;border-radius:12px;">ثبت درخواست مشاوره آنالیز ۳۰ دقیقه‌ای</a>
</div>`;
  return `<!DOCTYPE html><html dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;background:#f6f6f7;font-family:Tahoma,Arial,sans-serif;">
<span style="display:none;font-size:0;line-height:0;opacity:0;">${PREVIEW}</span>
<div style="max-width:600px;margin:0 auto;padding:24px 12px;">
<div dir="rtl" style="background:#fff;border-radius:16px;padding:28px 24px;font-size:16px;line-height:1.95;color:#222;text-align:right;">
${P("سلام، علی لطفی هستم.")}
${P("چیزی تا سال ۲۰۲۷ نمونده.")}
${P("واقعیت اینه که خیلی از بیزینس‌ها هنوز برای جذب مشتری به شانس تکیه می‌کنن: معرفی این و اون، پست گذاشتن بی‌هدف، یا تبلیغاتی که فقط پول می‌سوزونه و مشتری واقعی نمیاره.")}
${P("اگر ورودی مشتری شما قابل پیش‌بینی نباشه، بیزینس همیشه تو وضعیت شکننده می‌مونه.")}
${P("به همین خاطر، تصمیم گرفتم این هفته تقویمم رو برای <strong>یک جلسه مشاوره آنالیز ۳۰ دقیقه‌ای (۱-به-۱)</strong> باز کنم. کاملاً رایگان.")}
${P("اعضای خبرنامه ما چند هزار نفرن و تمام این جلسات رو شخصاً خودم برگزار می‌کنم. برای همین، <strong>این هفته فقط امکان انتخاب و پذیرش ۸ بیزینس رو دارم.</strong>")}
${button}
${H("من کی هستم و چرا این جلسه رو گذاشتم؟")}
${UL([
    "کار اصلی من طراحی <strong>سیستم‌های جذب مشتری و تبلیغات</strong> برای بیزینس‌های آمریکا و کاناداست.",
    "فقط در ۳ ماه گذشته، بیش از <strong>۲۰۰ بیزینس ایرانی</strong> در آمریکا و کانادا رو بررسی و راهنمایی کردم.",
    "من با <strong>عدد و نتیجه واقعی</strong> کار می‌کنم، نه با حرف‌های انگیزشی و تعداد ویو و فالوور.",
  ])}
${P("این جلسه گپ دوستانه یا معرفی دوره آموزشی نیست. قراره با هم دقیق ببینیم مشتری‌های شما الان از کجا میان و بیزینس کجا داره مشتری از دست میده.")}
${H("تو این ۳۰ دقیقه چی رو بررسی می‌کنیم؟")}
${UL([
    "<strong>۱. ویترین و اولین نگاه مشتری:</strong> وقتی مشتری پیج یا سایت شما رو می‌بینه، چقدر اعتماد می‌کنه؟ چرا قبل از پیام دادن میره؟",
    "<strong>۲. مسیرهای جذب مشتری برای ۲۰۲۷:</strong> الان مشتری‌هاتون از کجا میان؟ این ورودی برای هدف‌های سال جدید کافیه، یا به شانس و معرف وابسته‌اید؟",
    "<strong>۳. وضعیت واقعی تبلیغات:</strong> تبلیغاتی که تا امروز رفتید، تماس و مشتری واقعی آورده یا فقط هزینه بوده؟ برای کار شما چی جواب میده؟",
  ])}
${H("این جلسه برای کیه؟")}
${UL([
    "صاحبان بیزینس فعال در آمریکا و کانادا، با مشتری و خدمات واقعی.",
    "کسانی که برای ۲۰۲۷ دنبال پایداری و ورودی منظم مشتری هستن.",
  ])}
${P('<span style="font-size:14px;color:#555;">اگر هنوز در مرحله ایده هستید یا بیزینس فعالی ندارید، این جلسه برای شما نیست.</span>')}
${H("روند انتخاب و ثبت درخواست")}
${P("۱. روی دکمه زیر بزنید و فرم کوتاه بیزینستون رو پر کنید (کمتر از ۲ دقیقه).")}
${P("۲. همه درخواست‌ها رو شخصاً بررسی می‌کنم و با <strong>۸ بیزینسی که این هفته انتخاب میشن</strong>، در واتس‌اپ زمان جلسه رو هماهنگ می‌کنم.")}
${button}
<p style="margin:20px 0 0;">ارادتمند،<br/><strong>علی لطفی</strong></p>
</div></div></body></html>`;
}

// Second version: short webinar follow-up, sent and measured separately from the first.
export const SUBJECT_V2 = "یک جلسه خصوصی برای آنالیز جذب مشتری و تبلیغات بیزینس‌ت (ظرفیت ۸ نفر)";
export const PREVIEW_V2 = "آنالیز مستقیم سیستم جذب مشتری و تبلیغات بیزینس‌ت — این هفته فقط ۸ بیزینس";

const escapeHtml = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));

export function buildOfferHtmlV2(link: string, name = ""): string {
  const greeting = name ? `سلام ${escapeHtml(name)}،` : "سلام،";
  return `<!DOCTYPE html><html dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;background:#f6f6f7;font-family:Tahoma,Arial,sans-serif;">
<span style="display:none;font-size:0;line-height:0;opacity:0;">${PREVIEW_V2}</span>
<div style="max-width:600px;margin:0 auto;padding:24px 12px;">
<div dir="rtl" style="background:#fff;border-radius:16px;padding:28px 24px;font-size:16px;line-height:1.95;color:#222;text-align:right;">
${P(greeting)}
${P("اگر توی <strong>وبینار افزایش مشتری ۲۰۲۷</strong> با من بودی، دیدی که چطور فرمول‌های جذب مشتری در آمریکا و کانادا رو باز کردیم.")}
${P("اما روی وبینار نمیشه تک‌تک بیزینس‌ها رو بررسی کرد. واقعیت اینه که توی اکثر بیزینس‌ها، مشکل از تلاش یا کیفیت کار نیست؛ <strong>دقیقاً یک یا دو نشتی اساسی در سیستم جذب مشتری و تبلیغات هست</strong> که باعث میشه یا مشتری نیاد، یا تبلیغات فقط هزینه روی دستت بذاره.")}
${P("به همین دلیل، تصمیم گرفتم این هفته تقویمم رو اختصاصی باز کنم و برای <strong>فقط ۸ بیزینس فعال</strong>، یک جلسه خصوصی و بدون تعارف ۳۰ دقیقه‌ای بذارم:")}
${P('<strong style="font-size:17px;color:#111;">آنالیز مستقیم سیستم جذب مشتری و تبلیغات بیزینس‌ت.</strong>')}
${P("تو این جلسه تعارف نداریم، گپ دوستانه هم نیست. دقیقاً با هم می‌شینیم و:")}
${P("۱. سیستم فعلی تبلیغاتت رو بررسی می‌کنیم تا ببینیم چرا هزینه میده ولی مشتری کافی یا درست نمیاره.")}
${P("۲. مسیر جذب مشتری بیزینست رو کالبدشکافی می‌کنیم تا گلوگاه اصلی که جلوی ورودی منظم مشتری رو گرفته مشخص بشه.")}
${P("⚠️ <strong>ظرفیت این هفته فقط ۸ بیزینسه.</strong> هزینه‌ای دریافت نمیشه، اما ظرفیت به شدت محدوده و درخواست‌ها رو شخصاً بررسی و انتخاب می‌کنم.")}
${P("اگر می‌خوای بیزینست جزو این ۸ مورد باشه، روی لینک زیر بزن و فرم کوتاه رو پر کن:")}
<div style="text-align:center;margin:22px 0;">
<a href="${link}" style="display:inline-block;background:#EA5B2B;color:#fff;text-decoration:none;font-weight:bold;font-size:16px;padding:14px 24px;border-radius:12px;">ثبت درخواست آنالیز جذب مشتری و تبلیغات با علی لطفی</a>
</div>
<p style="margin:20px 0 0;">ارادتمند،<br/><strong>علی لطفی</strong></p>
</div></div></body></html>`;
}

/** Each version has its own campaign tag, so sends, de-duplication and stats never mix. */
export const OFFER_VERSIONS = {
  v1: { campaign: "audit2027_offer", subject: SUBJECT, build: (link: string, _name: string) => buildOfferHtml(link) },
  v2: { campaign: "audit2027_offer_v2", subject: SUBJECT_V2, build: buildOfferHtmlV2 },
} as const;
export type OfferVersion = keyof typeof OFFER_VERSIONS;
