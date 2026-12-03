import { z } from "zod";
import { IGFREE_WEBINAR } from "./dedicatedWebinars";

export const IG_ADS_CHECKLIST_PATH = "/igads-checklist";
export const igFreeGiftSchema = z.object({
  email: z.string().trim().email("لطفاً ایمیل معتبر وارد کنید.").max(255),
  business: z.string().trim().min(1, "لطفاً بیزینس خود را بنویسید.").max(500, "توضیحات بیزینس باید کمتر از ۵۰۰ کاراکتر باشد."),
});

export function buildIgFreeGiftWhatsAppUrl(input: z.input<typeof igFreeGiftSchema>): string {
  const { email, business } = igFreeGiftSchema.parse(input);
  const message = [
    "سلام علی جان، برای دریافت هدیه وبینار افزایش مشتری ۲۰۲۷ پیام می‌دهم.",
    `📧 ایمیل: ${email.toLowerCase()}`,
    `🏢 بیزینس من: ${business}`,
    "🎁 چک لیست شکست تبلیغات اینستاگرامی (PDF):",
    `https://ladybosslook.com${IG_ADS_CHECKLIST_PATH}`,
  ].join("\n\n");
  return `https://wa.me/${IGFREE_WEBINAR.whatsappNumber}?text=${encodeURIComponent(message)}`;
}