import { Link, useLocation, useSearchParams } from "react-router-dom";
import { CheckCircle2, MessageCircle } from "lucide-react";
import { SEOHead } from "@/components/SEOHead";
import { AUDIT2027_WHATSAPP } from "@/lib/audit2027";

export default function Audit2027ThankYou() {
  const { state } = useLocation();
  const [searchParams] = useSearchParams();
  // "done=1" is the link in the confirmation email; it carries no personal details.
  const submitted = state?.auditSubmitted === true || searchParams.get("done") === "1";
  const whatsappUrl = typeof state?.whatsappUrl === "string" && state.whatsappUrl.startsWith(`https://wa.me/${AUDIT2027_WHATSAPP}?text=`)
    ? state.whatsappUrl : `https://wa.me/${AUDIT2027_WHATSAPP}`;

  return (
    <div dir="rtl" lang="fa" className="min-h-[100svh] bg-background px-5 py-10 font-farsi text-foreground">
      <SEOHead title="درخواست مشاوره آنالیز | علی لطفی" description="مرحله بعد از ثبت درخواست مشاوره آنالیز رایگان بیزینس برای ۲۰۲۷." locale="fa_IR" />
      <main className="mx-auto max-w-md space-y-6">
        <section className="rounded-2xl bg-card p-6 text-center shadow-ios">
          <CheckCircle2 className="mx-auto mb-4 h-12 w-12 text-primary" aria-hidden="true" />
          <h1 className="text-2xl font-extrabold leading-9">{submitted ? "درخواست شما ثبت شد!" : "مشاوره آنالیز بیزینس برای ۲۰۲۷"}</h1>
          <p className="mt-3 text-sm leading-7">{submitted ? "ممنون که درباره بیزینستون گفتید. درخواست شما برای بررسی به دست ما رسید." : "برای درخواست جلسه رایگان، اول فرم کوتاه بیزینستون رو پر کنید."}</p>
        </section>
        {submitted ? <>
          <section className="space-y-3 rounded-2xl bg-card p-5 shadow-ios">
            <h2 className="text-lg font-bold">قدم بعدی: پیام واتس‌اپ رو ارسال کنید</h2>
            <p className="text-sm leading-7">واتس‌اپ در صفحه جدا باز میشه. پیام آماده رو ارسال کنید تا اگر انتخاب شدید، بتونیم زمان جلسه رو هماهنگ کنیم. اگر باز نشد، روی دکمه زیر بزنید.</p>
            <a href={whatsappUrl} target="_blank" rel="noopener noreferrer" className="flex min-h-[56px] items-center justify-center gap-2 rounded-xl bg-primary px-4 font-bold text-primary-foreground shadow-ios active:scale-[0.98]">
              <MessageCircle className="h-5 w-5" aria-hidden="true" />ادامه در واتس‌اپ
            </a>
          </section>
          <p className="text-center text-sm leading-7">این هفته <strong>۸ بیزینس</strong> برای جلسه رایگان انتخاب میشن. ثبت درخواست به معنی رزرو قطعی جلسه نیست. در صورت انتخاب، در واتس‌اپ با شما هماهنگ می‌کنیم.</p>
        </> : <Link to="/l/audit2027" className="flex min-h-[56px] items-center justify-center rounded-xl bg-primary px-4 font-bold text-primary-foreground shadow-ios active:scale-[0.98]">ثبت درخواست مشاوره رایگان</Link>}
      </main>
    </div>
  );
}