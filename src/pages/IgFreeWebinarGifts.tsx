import { useState } from "react";
import { Gift, Mail, BriefcaseBusiness, MessageCircle, FileCheck2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { SEOHead } from "@/components/SEOHead";
import { buildIgFreeGiftWhatsAppUrl, igFreeGiftSchema } from "@/lib/igFreeGiftMessage";

export default function IgFreeWebinarGifts() {
  const [email, setEmail] = useState("");
  const [business, setBusiness] = useState("");
  const [errors, setErrors] = useState<{ email?: string; business?: string }>({});

  function submit(event: React.FormEvent) {
    event.preventDefault();
    const result = igFreeGiftSchema.safeParse({ email, business });
    if (!result.success) {
      const fields = result.error.flatten().fieldErrors;
      setErrors({ email: fields.email?.[0], business: fields.business?.[0] });
      return;
    }
    setErrors({});
    window.location.assign(buildIgFreeGiftWhatsAppUrl(result.data));
  }

  return (
    <>
      <SEOHead title="هدیه وبینار افزایش مشتری ۲۰۲۷ | Rilo" description="چک لیست شکست تبلیغات اینستاگرامی؛ هدیه ویژه وبینار افزایش مشتری ۲۰۲۷ با علی لطفی." locale="fa_IR" />
      <main dir="rtl" lang="fa" className="min-h-screen bg-background px-5 py-10 font-farsi text-foreground sm:py-16">
        <div className="mx-auto max-w-md">
          <header className="text-center">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-secondary text-secondary-foreground"><Gift className="h-8 w-8" /></div>
            <p className="mt-5 text-sm font-semibold text-primary">وبینار افزایش مشتری ۲۰۲۷</p>
            <h1 className="mt-2 text-2xl font-black leading-relaxed">هدیه ویژه شما آماده است 🎁</h1>
          </header>
          <div className="my-6 flex items-center gap-3 bg-muted px-4 py-4 rounded-lg">
            <FileCheck2 className="h-8 w-8 shrink-0 text-primary" />
            <div><h2 className="text-base font-bold leading-7">چک لیست شکست تبلیغات اینستاگرامی</h2><p className="text-sm leading-6">۶ اشتباه که باعث می‌شود تبلیغات شکست بخورد</p></div>
          </div>
          <form onSubmit={submit} noValidate className="space-y-5">
            <div>
              <label htmlFor="gift-email" className="mb-2 flex items-center justify-between text-sm font-bold"><span className="flex items-center gap-2"><Mail className="h-4 w-4" /> ایمیل شما</span><span lang="en">Email</span></label>
              <Input id="gift-email" type="email" autoComplete="email" dir="ltr" value={email} onChange={e => { setEmail(e.target.value); setErrors(previous => ({ ...previous, email: undefined })); }} maxLength={255} placeholder="you@example.com" required aria-invalid={Boolean(errors.email)} aria-describedby={errors.email ? "gift-email-error" : undefined} className="h-12 text-base" />
              {errors.email && <p id="gift-email-error" role="alert" className="mt-2 text-sm text-destructive">{errors.email}</p>}
            </div>
            <div>
              <label htmlFor="gift-business" className="mb-2 flex items-center justify-between text-sm font-bold"><span className="flex items-center gap-2"><BriefcaseBusiness className="h-4 w-4" /> بیزینس شما</span><span lang="en">Business</span></label>
              <Textarea id="gift-business" dir="auto" value={business} onChange={e => { setBusiness(e.target.value); setErrors(previous => ({ ...previous, business: undefined })); }} maxLength={500} placeholder="نام بیزینس و کاری که انجام می‌دهید…" required aria-invalid={Boolean(errors.business)} aria-describedby={errors.business ? "gift-business-error" : undefined} className="min-h-28 resize-y text-base" />
              {errors.business && <p id="gift-business-error" role="alert" className="mt-2 text-sm text-destructive">{errors.business}</p>}
            </div>
            <Button type="submit" className="h-14 w-full gap-2 bg-success text-success-foreground active:bg-success/90 text-base font-bold"><MessageCircle className="h-5 w-5" /> دریافت هدیه در واتساپ</Button>
          </form>
          <p className="mt-5 text-center text-sm leading-7">با علی لطفی · Rilo</p>
        </div>
      </main>
    </>
  );
}