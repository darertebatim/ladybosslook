// Fixed bottleneck labels, mirrored from src/lib/audit2027.ts (labels.test.ts keeps them equal).
// The email shows only these, never stored free text, so nobody can inject their own wording.
export const BOTTLENECK_LABELS: Record<string, string> = {
  inconsistent_clients: "ورودی مشتری‌هام منظم و قابل پیش‌بینی نیست",
  unqualified_inquiries: "پیام و تماس دارم، ولی مشتری مناسب کم دارم",
  low_conversion: "خیلی از متقاضی‌ها به مشتری تبدیل نمی‌شن",
  ineffective_ads: "تبلیغاتم نتیجه کافی نمیاره",
  capacity: "وقت یا ظرفیت تیمم برای رشد کافی نیست",
  unclear_priority: "نمی‌دونم برای رشد اول روی چی تمرکز کنم",
  other: "مانع دیگه‌ای دارم",
};

export function bottleneckText(choices: unknown): string {
  if (!Array.isArray(choices)) return "";
  return [...new Set(choices.map(String))].map((c) => BOTTLENECK_LABELS[c]).filter(Boolean).join("\n");
}
