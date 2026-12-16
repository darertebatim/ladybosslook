import { useRef, useState } from "react";
import { ArrowDown, CheckCircle2, MessageCircle, ShieldCheck, Timer, UserCheck, Users } from "lucide-react";
import { SEOHead } from "@/components/SEOHead";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import {
  AUDIT_QUESTIONS,
  AUDIT_QUESTION_KEYS,
  auditApplicationSchema,
  buildAuditSubmissionRow,
  buildAuditWhatsAppUrl,
  type AuditQuestionKey,
} from "@/lib/audit2027";

type FieldKey = "name" | "email" | "business" | "bottleneck" | AuditQuestionKey;

const CHECKPOINTS = [
  {
    title: "ویترین و اولین نگاه مشتری",
    text: "وقتی مشتری پیج یا سایت شما رو می‌بینه، چقدر اعتماد می‌کنه؟ چرا قبل از پیام دادن میره؟",
  },
  {
    title: "مسیرهای جذب مشتری برای ۲۰۲۷",
    text: "الان مشتری‌هاتون از کجا میان؟ این ورودی برای هدف‌های سال جدید کافیه، یا به شانس و معرف وابسته‌اید؟",
  },
  {
    title: "وضعیت واقعی تبلیغات",
    text: "تبلیغاتی که تا امروز رفتید، تماس و مشتری واقعی آورده یا فقط هزینه بوده؟ برای کار شما چی جواب میده؟",
  },
];

const inputClass =
  "min-h-[52px] w-full rounded-xl border-2 border-neutral-300 bg-neutral-50 px-4 text-base text-neutral-900 outline-none focus:border-orange-500 focus:bg-white";

export default function Audit2027() {
  const { toast } = useToast();
  const formRef = useRef<HTMLFormElement>(null);
  const [values, setValues] = useState<Partial<Record<FieldKey, string>>>({});
  const [errors, setErrors] = useState<Partial<Record<FieldKey, string>>>({});
  const [submitting, setSubmitting] = useState(false);

  const set = (key: FieldKey, value: string) => {
    setValues((prev) => ({ ...prev, [key]: value }));
    setErrors((prev) => ({ ...prev, [key]: undefined }));
  };

  const scrollToForm = () => formRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (submitting) return;
    const parsed = auditApplicationSchema.safeParse({ name: "", email: "", business: "", bottleneck: "", ...values });
    if (!parsed.success) {
      const fieldErrors = parsed.error.flatten().fieldErrors as Partial<Record<FieldKey, string[]>>;
      const next: Partial<Record<FieldKey, string>> = {};
      (Object.keys(fieldErrors) as FieldKey[]).forEach((k) => (next[k] = fieldErrors[k]?.[0]));
      setErrors(next);
      const first = (["name", "email", "business", ...AUDIT_QUESTION_KEYS, "bottleneck"] as FieldKey[]).find((k) => next[k]);
      if (first) document.getElementById(`audit-${first}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }
    setSubmitting(true);
    try {
      const { error } = await (supabase as any).from("form_submissions").insert(buildAuditSubmissionRow(parsed.data));
      if (error) throw error;
      window.location.assign(buildAuditWhatsAppUrl(parsed.data));
    } catch (err) {
      console.error("audit2027 submit failed", err);
      toast({ title: "خطا", description: "درخواست ثبت نشد. لطفاً دوباره تلاش کنید.", variant: "destructive" });
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-[100svh] bg-gradient-to-b from-orange-50 via-white to-white">
      <SEOHead
        title="مشاوره آنالیز ۳۰ دقیقه‌ای بیزینس برای ۲۰۲۷ | علی لطفی"
        description="جلسه خصوصی و رایگان ۳۰ دقیقه‌ای با علی لطفی برای بررسی سیستم جذب مشتری بیزینس شما. این هفته فقط ۸ بیزینس پذیرفته می‌شوند."
        locale="fa_IR"
      />

      <main dir="rtl" lang="fa" className="mx-auto flex w-full max-w-md flex-col gap-5 px-5 py-6 font-farsi text-neutral-900">
        <header className="text-center">
          <p className="mx-auto inline-flex items-center gap-1.5 rounded-full bg-neutral-900 px-3 py-1.5 text-xs font-bold text-white">
            🇺🇸 ویژه بیزینس‌های آمریکا و کانادا 🇨🇦
          </p>
          <h1 className="mt-4 text-[26px] font-black leading-[1.5]">
            مشاوره آنالیز ۳۰ دقیقه‌ای
            <br />
            <span className="text-orange-600">بیزینس شما برای ۲۰۲۷</span>
          </h1>
          <p className="mt-3 text-[15px] leading-8 text-neutral-700">
            یک جلسه خصوصی با علی لطفی. با هم دقیق می‌بینیم مشتری‌های شما از کجا میان و بیزینس کجا داره مشتری از دست میده.
          </p>
          <div className="mt-4 grid grid-cols-3 gap-2 text-xs font-bold">
            <span className="flex flex-col items-center gap-1 rounded-xl bg-white p-2.5 shadow-ios"><Timer className="h-5 w-5 text-orange-600" />۳۰ دقیقه ۱-به-۱</span>
            <span className="flex flex-col items-center gap-1 rounded-xl bg-white p-2.5 shadow-ios"><ShieldCheck className="h-5 w-5 text-orange-600" />کاملاً رایگان</span>
            <span className="flex flex-col items-center gap-1 rounded-xl bg-white p-2.5 shadow-ios"><Users className="h-5 w-5 text-orange-600" />فقط ۸ بیزینس</span>
          </div>
        </header>

        <section className="rounded-2xl bg-white p-4 shadow-ios">
          <h2 className="text-base font-extrabold">تو این ۳۰ دقیقه چی رو بررسی می‌کنیم؟</h2>
          <ol className="mt-3 space-y-3">
            {CHECKPOINTS.map((c, i) => (
              <li key={c.title} className="flex gap-3">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-orange-600 text-sm font-black text-white">
                  {(i + 1).toLocaleString("fa-IR")}
                </span>
                <div>
                  <h3 className="text-sm font-bold">{c.title}</h3>
                  <p className="mt-0.5 text-[13px] leading-6 text-neutral-700">{c.text}</p>
                </div>
              </li>
            ))}
          </ol>
        </section>

        <div className="text-center">
          <p className="text-sm font-bold">فرم کوتاه زیر رو پر کنید (کمتر از ۲ دقیقه)</p>
          <ArrowDown className="mx-auto mt-1 h-6 w-6 animate-bounce text-orange-600" aria-hidden="true" />
        </div>

        <form ref={formRef} onSubmit={handleSubmit} noValidate className="scroll-mt-4 space-y-5 rounded-2xl border-2 border-orange-200 bg-white p-4 shadow-ios">
          <h2 className="text-center text-lg font-extrabold">ثبت درخواست مشاوره آنالیز</h2>

          <TextField id="name" label="نام و نام خانوادگی" en="Full name" error={errors.name}>
            <input id="audit-name" type="text" autoComplete="name" maxLength={100} value={values.name ?? ""} onChange={(e) => set("name", e.target.value)} className={inputClass} />
          </TextField>

          <TextField id="email" label="ایمیل" en="Email" error={errors.email}>
            <input id="audit-email" type="email" inputMode="email" autoComplete="email" dir="ltr" maxLength={254} placeholder="you@example.com" value={values.email ?? ""} onChange={(e) => set("email", e.target.value)} className={inputClass} />
          </TextField>

          <TextField id="business" label="نام و حوزه بیزینس شما" en="Business & niche" hint="مثلاً: کلینیک پوست، بازسازی ساختمان، حسابداری" error={errors.business}>
            <input id="audit-business" type="text" autoComplete="organization" maxLength={150} value={values.business ?? ""} onChange={(e) => set("business", e.target.value)} className={inputClass} />
          </TextField>

          {AUDIT_QUESTION_KEYS.map((key) => {
            const q = AUDIT_QUESTIONS[key];
            return (
              <div key={key} id={`audit-${key}`} role="radiogroup" aria-labelledby={`audit-${key}-label`}>
                <p id={`audit-${key}-label`} className="mb-2 text-sm font-bold leading-7">{q.fa}</p>
                <div className="grid gap-2">
                  {q.options.map((o) => {
                    const selected = values[key] === o.value;
                    return (
                      <button
                        key={o.value}
                        type="button"
                        role="radio"
                        aria-checked={selected}
                        onClick={() => set(key, o.value)}
                        className={`flex min-h-[48px] items-center justify-between gap-2 rounded-xl border-2 px-4 text-right text-sm font-semibold transition active:scale-[0.99] ${
                          selected ? "border-orange-600 bg-orange-50 text-neutral-900" : "border-neutral-200 bg-white text-neutral-800"
                        }`}
                      >
                        <span>{o.fa}</span>
                        <CheckCircle2 className={`h-5 w-5 shrink-0 ${selected ? "text-orange-600" : "text-neutral-200"}`} aria-hidden="true" />
                      </button>
                    );
                  })}
                </div>
                {errors[key] && <p role="alert" className="mt-2 text-xs font-semibold text-rose-600">{errors[key]}</p>}
              </div>
            );
          })}

          <TextField id="bottleneck" label="بزرگ‌ترین مانع رشد بیزینستون برای ۲۰۲۷ چیه؟" en="" hint="در یکی دو جمله، با زبان خودتون بنویسید." error={errors.bottleneck}>
            <textarea id="audit-bottleneck" rows={3} maxLength={600} value={values.bottleneck ?? ""} onChange={(e) => set("bottleneck", e.target.value)} className={`${inputClass} py-3 leading-7`} />
          </TextField>

          <button
            type="submit"
            disabled={submitting}
            className="flex min-h-[56px] w-full items-center justify-center gap-2 rounded-xl bg-orange-600 text-base font-bold text-white shadow-ios transition active:scale-[0.98] disabled:opacity-60"
          >
            <MessageCircle className="h-5 w-5" aria-hidden="true" />
            {submitting ? "در حال ثبت..." : "ثبت درخواست و ادامه در واتس‌اپ"}
          </button>
          <p className="text-center text-xs leading-6 text-neutral-600">
            همه درخواست‌ها رو شخصاً بررسی می‌کنم. با ۸ بیزینسی که انتخاب میشن، زمان جلسه رو در واتس‌اپ هماهنگ می‌کنیم.
          </p>
        </form>

        <section className="rounded-2xl bg-neutral-900 p-4 text-white">
          <div className="mb-2 flex items-center gap-2">
            <UserCheck className="h-5 w-5 text-amber-400" aria-hidden="true" />
            <h2 className="text-base font-extrabold">علی لطفی کیه؟</h2>
          </div>
          <ul className="space-y-2 text-sm leading-7 text-white">
            <li>• کار اصلی من طراحی سیستم جذب مشتری و تبلیغات برای بیزینس‌های آمریکا و کاناداست.</li>
            <li>• فقط در ۳ ماه گذشته، بیش از ۲۰۰ بیزینس ایرانی رو بررسی و راهنمایی کردم.</li>
            <li>• با عدد و نتیجه واقعی کار می‌کنم، نه با حرف انگیزشی و تعداد فالوور.</li>
          </ul>
        </section>

        <section className="rounded-2xl bg-white p-4 shadow-ios">
          <h2 className="text-base font-extrabold">این جلسه برای کیه؟</h2>
          <ul className="mt-2 space-y-2 text-sm leading-7 text-neutral-800">
            <li className="flex gap-2"><CheckCircle2 className="mt-1 h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />صاحبان بیزینس فعال در آمریکا و کانادا، با مشتری و خدمات واقعی.</li>
            <li className="flex gap-2"><CheckCircle2 className="mt-1 h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />کسانی که برای ۲۰۲۷ دنبال پایداری و ورودی منظم مشتری هستن.</li>
          </ul>
          <p className="mt-3 text-xs leading-6 text-neutral-600">اگر هنوز در مرحله ایده هستید یا بیزینس فعالی ندارید، این جلسه برای شما نیست.</p>
        </section>

        <button
          type="button"
          onClick={scrollToForm}
          className="mb-6 min-h-[52px] w-full rounded-xl bg-orange-600 text-base font-bold text-white shadow-ios active:scale-[0.98]"
        >
          ثبت درخواست مشاوره آنالیز
        </button>
      </main>
    </div>
  );
}

function TextField({ id, label, en, hint, error, children }: { id: string; label: string; en: string; hint?: string; error?: string; children: React.ReactNode }) {
  return (
    <div>
      <label htmlFor={`audit-${id}`} className="mb-2 flex items-center justify-between gap-2 text-sm font-bold leading-7">
        <span>{label}</span>
        {en && <span lang="en" dir="ltr" className="text-xs font-semibold text-neutral-500">{en}</span>}
      </label>
      {children}
      {hint && !error && <p className="mt-1.5 text-xs text-neutral-500">{hint}</p>}
      {error && <p role="alert" className="mt-1.5 text-xs font-semibold text-rose-600">{error}</p>}
    </div>
  );
}
