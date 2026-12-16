import { Link, useLocation, useSearchParams } from "react-router-dom";
import { Check, MessageCircle } from "lucide-react";
import { SEOHead } from "@/components/SEOHead";
import { AUDIT_WHATSAPP_GENERIC_URL, isAuditWhatsAppUrl, loadAuditWhatsAppUrl } from "@/lib/audit2027";

const STEPS = [
  { title: "فرم درخواست شما ثبت شد", text: "جواب‌های شما به دست ما رسید.", done: true },
  { title: "پیام آماده رو در واتس‌اپ ارسال کنید", text: "ادامه کار در واتس‌اپ انجام میشه. بدون این پیام نمی‌تونیم با شما هماهنگ کنیم.", done: false },
  { title: "بررسی درخواست و هماهنگی جلسه", text: "درخواست‌ها رو شخصاً بررسی می‌کنم و با بیزینس‌های انتخاب‌شده در واتس‌اپ زمان جلسه رو هماهنگ می‌کنیم.", done: false },
];

export default function Audit2027ThankYou() {
  const { state } = useLocation();
  const [searchParams] = useSearchParams();
  // The applicant's own ready message: from the form they just sent, or saved on this device.
  const ownMessageUrl = isAuditWhatsAppUrl(state?.whatsappUrl) ? state.whatsappUrl : loadAuditWhatsAppUrl();
  // "done=1" is the link in the confirmation email; it carries no personal details.
  const submitted = state?.auditSubmitted === true || searchParams.get("done") === "1" || !!ownMessageUrl;
  const whatsappUrl = ownMessageUrl ?? AUDIT_WHATSAPP_GENERIC_URL;

  return (
    <div dir="rtl" lang="fa" className="min-h-[100svh] bg-background px-5 py-10 font-farsi text-foreground">
      <SEOHead title="درخواست شما ثبت شد | مشاوره آنالیز ۲۰۲۷" description="مرحله بعد از ثبت درخواست مشاوره آنالیز رایگان بیزینس برای ۲۰۲۷." locale="fa_IR" />
      <main className="mx-auto max-w-md space-y-5">
        <header className="text-center">
          <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-ios">
            <Check className="h-9 w-9" strokeWidth={3} aria-hidden="true" />
          </div>
          <h1 className="text-2xl font-extrabold leading-9">ثبت درخواست شما کامل شد</h1>
          <p className="mt-2 text-sm leading-7">ممنون که درباره بیزینستون گفتید. <strong>ادامه کار در واتس‌اپ انجام میشه.</strong></p>
        </header>

        <section className="space-y-4 rounded-2xl bg-card p-5 shadow-ios">
          <h2 className="text-lg font-bold">پیام واتس‌اپ رو فرستادید؟</h2>
          <p className="text-sm leading-7">واتس‌اپ با یک پیام آماده باز شد. اگر باز نشد یا پیام رو <strong className="underline underline-offset-4">ارسال نکردید</strong>، از دکمه زیر دوباره بازش کنید و فقط دکمه ارسال رو بزنید.</p>
          <a href={whatsappUrl} target="_blank" rel="noopener noreferrer" className="flex min-h-[56px] items-center justify-center gap-2 rounded-xl bg-primary px-4 font-bold text-primary-foreground shadow-ios active:scale-[0.98]">
            <MessageCircle className="h-5 w-5" aria-hidden="true" />ارسال دوباره پیام آماده در واتس‌اپ
          </a>
          <p className="text-center text-xs leading-6">اگر پیام رو قبلاً فرستادید، لازم نیست کار دیگه‌ای بکنید.</p>
        </section>

        <section className="rounded-2xl bg-card p-5 shadow-ios">
          <h2 className="mb-4 text-lg font-bold">مراحل کار</h2>
          <ol className="space-y-4">
            {STEPS.map((s, i) => (
              <li key={s.title} className="flex gap-3">
                <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-bold ${s.done ? "bg-primary text-primary-foreground" : "bg-muted text-foreground"}`}>
                  {s.done ? <Check className="h-4 w-4" strokeWidth={3} aria-hidden="true" /> : (i + 1).toLocaleString("fa-IR")}
                </span>
                <div>
                  <p className="font-bold leading-7">{s.title}</p>
                  <p className="text-sm leading-7">{s.text}</p>
                </div>
              </li>
            ))}
          </ol>
        </section>

        <p className="text-center text-sm leading-7">این هفته برای <strong>۸ بیزینس</strong> ظرفیت مشاوره رایگان داریم. ثبت درخواست به معنی رزرو قطعی جلسه نیست.</p>
        {!submitted && <p className="text-center text-sm leading-7">هنوز فرم رو پر نکردید؟ <Link to="/l/audit2027" className="font-bold underline underline-offset-4">ثبت درخواست مشاوره رایگان</Link></p>}
      </main>
    </div>
  );
}
