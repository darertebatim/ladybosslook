import { z } from "zod";

/** form_submissions.source for /l/audit2027 applications */
export const AUDIT2027_SOURCE = "audit2027_application";
export const AUDIT2027_WHATSAPP = "16265028538";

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
  bottleneck: z.string().trim().min(5, "چند کلمه درباره‌اش بنویسید.").max(600, "حداکثر ۶۰۰ کاراکتر."),
});

export type AuditApplication = z.infer<typeof auditApplicationSchema>;

export const AUDIT_STEPS: (keyof AuditApplication)[][] = [
  ["email"],
  ["name", "business"],
  ["years"],
  ["team"],
  ["revenue"],
  ["acquisition"],
  ["bottleneck"],
];

/** Validate only the visible step; no application is saved until final submission. */
export function validateAuditStep(step: number, values: Partial<Record<keyof AuditApplication, string>>) {
  const errors: Partial<Record<keyof AuditApplication, string>> = {};
  for (const key of AUDIT_STEPS[step] ?? []) {
    const result = auditApplicationSchema.shape[key].safeParse(values[key] ?? "");
    if (!result.success) errors[key] = result.error.issues[0].message;
  }
  return errors;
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
      bottleneck: a.bottleneck,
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
    `🚧 بزرگ‌ترین مانع برای ۲۰۲۷:\n${a.bottleneck}`,
    "ممنون میشم اگر انتخاب شدم، زمان جلسه رو هماهنگ کنیم 🌺",
  ].join("\n\n");
  return `https://wa.me/${AUDIT2027_WHATSAPP}?text=${encodeURIComponent(message)}`;
}
