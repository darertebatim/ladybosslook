import { z } from "zod";

/** form_submissions.source for /l/audit2027 applications */
export const AUDIT2027_SOURCE = "audit2027_application";
export const AUDIT2027_WHATSAPP = "16265028538";
export const AUDIT2027_THANKYOU_PATH = "/l/audit2027/thankyou";
// The applicant's ready WhatsApp message, kept on their own device so the thank-you page can resend it after a reload.
const AUDIT_WHATSAPP_URL_KEY = "audit2027_whatsapp_url";
const AUDIT_WHATSAPP_PREFIX = `https://wa.me/${"16265028538"}?text=`;
export const AUDIT_WHATSAPP_GENERIC_URL = AUDIT_WHATSAPP_PREFIX + encodeURIComponent("سلام استاد علی\nمن فرم درخواست مشاوره آنالیز بیزینس برای ۲۰۲۷ رو پر کردم.");
export function isAuditWhatsAppUrl(value: unknown): value is string {
  return typeof value === "string" && value.startsWith(AUDIT_WHATSAPP_PREFIX);
}
export function saveAuditWhatsAppUrl(url: string) {
  try { localStorage.setItem(AUDIT_WHATSAPP_URL_KEY, url); } catch { /* private mode */ }
}
export function loadAuditWhatsAppUrl(): string | null {
  try { const v = localStorage.getItem(AUDIT_WHATSAPP_URL_KEY); return isAuditWhatsAppUrl(v) ? v : null; } catch { return null; }
}
/** Query parameter the offer email uses to pre-fill the applicant's email (base64url, so no address shows in the link). */
export const AUDIT_EMAIL_PARAM = "e";

/** Reads the pre-fill value from an offer-email link; anything that is not a valid email is ignored. */
export function decodeAuditEmailParam(value: string | null | undefined): string {
  if (!value || value.length > 400) return "";
  try {
    const binary = atob(value.replace(/-/g, "+").replace(/_/g, "/"));
    const text = new TextDecoder().decode(Uint8Array.from(binary, (c) => c.charCodeAt(0)));
    const parsed = z.string().trim().toLowerCase().email().max(254).safeParse(text);
    return parsed.success ? parsed.data : "";
  } catch {
    return "";
  }
}

export const AUDIT_MAIN_QUESTION = "اگر تو این جلسه فقط به یک سؤال جواب بگیرید که کمک کنه از سقف فعلی بیزینستون عبور کنید، اون سؤال چیه؟";
export const AUDIT_BOTTLENECK_OPTIONS = [
  { value: "inconsistent_clients", fa: "ورودی مشتری‌هام منظم و قابل پیش‌بینی نیست" },
  { value: "unqualified_inquiries", fa: "پیام و تماس دارم، ولی مشتری مناسب کم دارم" },
  { value: "low_conversion", fa: "خیلی از متقاضی‌ها به مشتری تبدیل نمی‌شن" },
  { value: "ineffective_ads", fa: "تبلیغاتم نتیجه کافی نمیاره" },
  { value: "capacity", fa: "وقت یا ظرفیت تیمم برای رشد کافی نیست" },
  { value: "unclear_priority", fa: "نمی‌دونم برای رشد اول روی چی تمرکز کنم" },
  { value: "other", fa: "مانع دیگه‌ای دارم" },
];

interface Option {
  value: string;
  fa: string;
  en: string;
}

export const AUDIT_QUESTIONS = {
  years: {
    fa: "چند ساله این بیزینس رو دارید؟",
    en: "Years in business",
    options: [
      { value: "under_1", fa: "کمتر از ۱ سال", en: "Under 1 year" },
      { value: "1_3", fa: "۱ تا ۳ سال", en: "1–3 years" },
      { value: "3_5", fa: "۳ تا ۵ سال", en: "3–5 years" },
      { value: "5_plus", fa: "بیشتر از ۵ سال", en: "5+ years" },
    ],
  },
  team: {
    fa: "تنها کار می‌کنید یا تیم دارید؟",
    en: "Solo or team",
    options: [
      { value: "solo", fa: "تنها (همه کارها با خودمه)", en: "Solo" },
      { value: "small", fa: "تیم کوچک (۱ تا ۳ نفر)", en: "Small team (1–3)" },
      { value: "staffed", fa: "تیم ۴ نفر به بالا", en: "Team of 4+" },
    ],
  },
  revenue: {
    fa: "فروش سالانه تقریبی بیزینس شما چقدره؟ (دلار)",
    en: "Approx. annual revenue",
    options: [
      { value: "under_50k", fa: "زیر ۵۰ هزار دلار", en: "Under $50k" },
      { value: "50_150k", fa: "۵۰ تا ۱۵۰ هزار دلار", en: "$50k–$150k" },
      { value: "150_300k", fa: "۱۵۰ تا ۳۰۰ هزار دلار", en: "$150k–$300k" },
      { value: "300k_plus", fa: "بالای ۳۰۰ هزار دلار", en: "$300k+" },
    ],
  },
  acquisition: {
    fa: "بیشتر مشتری‌هاتون الان از کجا میان؟",
    en: "Main source of clients",
    options: [
      { value: "referrals", fa: "معرفی و دهان‌به‌دهان", en: "Referrals / word-of-mouth" },
      { value: "organic", fa: "محتوا و شبکه آشناها", en: "Organic content / network" },
      { value: "ads", fa: "تبلیغات پولی (اینستاگرام، گوگل و ...)", en: "Paid ads" },
    ],
  },
} satisfies Record<string, { fa: string; en: string; options: Option[] }>;

export type AuditQuestionKey = keyof typeof AUDIT_QUESTIONS;
export const AUDIT_QUESTION_KEYS = Object.keys(AUDIT_QUESTIONS) as AuditQuestionKey[];

const choice = (key: AuditQuestionKey) =>
  z
    .string({ required_error: "یکی از گزینه‌ها رو انتخاب کنید." })
    .refine((v) => AUDIT_QUESTIONS[key].options.some((o) => o.value === v), "یکی از گزینه‌ها رو انتخاب کنید.");

export const auditApplicationSchema = z.object({
  name: z.string().trim().min(2, "نام خودتون رو بنویسید.").max(100, "نام خیلی طولانیه."),
  email: z.string().trim().toLowerCase().email("لطفاً ایمیل معتبر وارد کنید.").max(254),
  business: z.string().trim().min(2, "نام و حوزه بیزینستون رو بنویسید.").max(150, "خیلی طولانیه."),
  years: choice("years"),
  team: choice("team"),
  revenue: choice("revenue"),
  acquisition: choice("acquisition"),
  bottleneck: z.array(z.string().refine((v) => AUDIT_BOTTLENECK_OPTIONS.some((o) => o.value === v), "گزینه معتبر انتخاب کنید.")).min(1, "حداقل یک گزینه انتخاب کنید.").max(AUDIT_BOTTLENECK_OPTIONS.length).transform((values) => [...new Set(values)]),
  mainQuestion: z.string().trim().max(600, "حداکثر ۶۰۰ کاراکتر.").optional(),
});

export type AuditApplication = z.infer<typeof auditApplicationSchema>;

export const AUDIT_STEPS: (keyof AuditApplication)[][] = [
  ["email"],
  ["name", "business"],
  ["years"],
  ["team"],
  ["revenue"],
  ["acquisition"],
  ["bottleneck", "mainQuestion"],
];

/** Validate only the visible step; no application is saved until final submission. */
export function validateAuditStep(step: number, values: Partial<AuditApplication>) {
  const errors: Partial<Record<keyof AuditApplication, string>> = {};
  for (const key of AUDIT_STEPS[step] ?? []) {
    const result = auditApplicationSchema.shape[key].safeParse(values[key] ?? (key === "bottleneck" ? [] : ""));
    if (!result.success) errors[key] = result.error.issues[0].message;
  }
  return errors;
}

export function auditBottleneckLabels(values: string[]): string {
  return values.map((value) => AUDIT_BOTTLENECK_OPTIONS.find((o) => o.value === value)?.fa ?? "").filter(Boolean).join("؛ ");
}

export function auditOptionLabel(key: AuditQuestionKey, value: string | null | undefined, lang: "fa" | "en" = "en"): string {
  const option = (AUDIT_QUESTIONS[key].options as Option[]).find((o) => o.value === value);
  return option ? option[lang] : "";
}

/** Row saved to form_submissions; answers live in meta so no schema change is needed. */
export function buildAuditSubmissionRow(input: z.input<typeof auditApplicationSchema>) {
  const a = auditApplicationSchema.parse(input);
  return {
    name: a.name,
    email: a.email,
    city: "",
    phone: "",
    source: AUDIT2027_SOURCE,
    round_id: null,
    meta: {
      business: a.business,
      years: a.years,
      team: a.team,
      revenue: a.revenue,
      acquisition: a.acquisition,
      bottleneck: auditBottleneckLabels(a.bottleneck),
      bottleneck_choices: a.bottleneck,
      mainQuestion: a.mainQuestion || "",
    },
  };
}

export function buildAuditWhatsAppUrl(input: z.input<typeof auditApplicationSchema>): string {
  const a = auditApplicationSchema.parse(input);
  const message = [
    "سلام استاد علی، درخواست مشاوره آنالیز ۳۰ دقیقه‌ای بیزینسم رو ثبت کردم.",
    [
      `👤 نام: ${a.name}`,
      `🏢 بیزینس: ${a.business}`,
      `📧 ایمیل: ${a.email}`,
    ].join("\n"),
    [
      `📅 سابقه: ${auditOptionLabel("years", a.years, "fa")}`,
      `👥 تیم: ${auditOptionLabel("team", a.team, "fa")}`,
      `📊 فروش سالانه: ${auditOptionLabel("revenue", a.revenue, "fa")}`,
      `🎯 ورودی مشتری: ${auditOptionLabel("acquisition", a.acquisition, "fa")}`,
    ].join("\n"),
    `🚧 موانع رشد برای ۲۰۲۷:\n${auditBottleneckLabels(a.bottleneck)}`,
    ...(a.mainQuestion ? [`❓ سؤال اصلی من برای جلسه:\n${a.mainQuestion}`] : []),
    "ممنون میشم اگر انتخاب شدم، زمان جلسه رو هماهنگ کنیم 🌺",
  ].join("\n\n");
  return `https://wa.me/${AUDIT2027_WHATSAPP}?text=${encodeURIComponent(message)}`;
}
