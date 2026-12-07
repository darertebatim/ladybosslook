import { z } from "zod";
import { IGFREE_WEBINAR } from "./dedicatedWebinars";

export const IG_ADS_CHECKLIST_PATH = "/igads-checklist";
export const igFreeGiftSchema = z.object({
  email: z.string().trim().email("لطفاً ایمیل معتبر وارد کنید.").max(255),
});

export function buildIgFreeGiftWhatsAppUrl(input: z.input<typeof igFreeGiftSchema>): string {
  const { email } = igFreeGiftSchema.parse(input);
  const message = [
    "سلام استاد علی، برای دریافت هدیه وبینار افزایش مشتری ۲۰۲۷ پیام می‌دهم.",
    `📧 ایمیل: ${email.toLowerCase()}`,
    "🎁 چک لیست شکست تبلیغات اینستاگرامی (PDF):",
    `https://ladybosslook.com${IG_ADS_CHECKLIST_PATH}`,
    "🎓 لینک دوره ۴ هفته‌ای جذب مشتری:",
    "https://ladybosslook.com/casigads/ig-ads-webinar",
    "🌺✅",
  ].join("\n\n");
  return `https://wa.me/${IGFREE_WEBINAR.whatsappNumber}?text=${encodeURIComponent(message)}`;
}