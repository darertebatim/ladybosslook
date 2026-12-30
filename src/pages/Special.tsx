import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowRight, CheckCircle2, ShieldCheck, Timer, Users } from 'lucide-react';
import { useMutation } from '@tanstack/react-query';
import { SEOHead } from '@/components/SEOHead';
import { supabase } from '@/integrations/supabase/client';
import { AUDIT_QUESTIONS, AUDIT_QUESTION_KEYS, decodeAuditEmailParam } from '@/lib/audit2027';
import { SMS_CONSENT_TEXT, specialApplicationSchema, specialWhatsAppUrl } from '@/lib/specialApplication';
const inputClass = 'mt-2 min-h-[48px] w-full rounded-xl border border-neutral-300 bg-white px-3 py-3 text-base text-black focus:outline-primary';
export default function Special() {
  const [params] = useSearchParams();
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [consent, setConsent] = useState(false);
  const [trap, setTrap] = useState('');
  const [whatsapp, setWhatsapp] = useState('');
  const mutation = useMutation({ mutationFn: async (values: ReturnType<typeof specialApplicationSchema.parse>) => {
    const { data, error } = await supabase.functions.invoke('submit-special-application', { body: { ...values, trap } });
    if (error || !data?.ok) throw new Error('Your application could not be saved. Please try again.');
    return values;
  }, onSuccess: values => { setWhatsapp(specialWhatsAppUrl(values)); document.getElementById('application')?.scrollIntoView({ behavior: 'smooth', block: 'start' }); } });
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (mutation.isPending) return;
    const form = new FormData(e.currentTarget);
    const parsed = specialApplicationSchema.safeParse({ ...Object.fromEntries(form), smsConsent: consent });
    if (!parsed.success) {
      setErrors(Object.fromEntries(parsed.error.issues.map(i => [i.path[0], i.message])));
      const first = parsed.error.issues[0]?.path[0];
      e.currentTarget.querySelector<HTMLElement>(`[name="${first}"]`)?.focus();
      return;
    }
    setErrors({}); mutation.mutate(parsed.data);
  }
  const fieldError = (key: string) => errors[key] && <p role="alert" className="mt-1 text-sm text-destructive">{errors[key]}</p>;
  return <div lang="en" dir="ltr" className="min-h-screen bg-gradient-to-b from-orange-50 via-white to-white text-black">
    <SEOHead url="https://ladybosslook.lovable.app/l/special" title="Free 2027 Business & Ads Analysis | Ali Lotfi" description="Apply for a free 30-minute business analysis with Ali Lotfi. Identify your customer acquisition and advertising bottlenecks. Eight businesses this week." />
    <main className="mx-auto max-w-5xl px-5 py-8 sm:py-14">
      <header className="mx-auto max-w-2xl text-center">
        <p className="inline-flex rounded-full bg-neutral-900 px-4 py-2 text-sm font-semibold text-white">For business owners in the US & Canada</p>
        <h1 className="mt-5 text-3xl font-black leading-tight sm:text-5xl">What’s standing between your business and its <span className="text-primary">2027 goals?</span></h1>
        <p className="mt-5 text-base leading-7">Get a <strong className="underline underline-offset-4">free, private 30-minute analysis with Ali Lotfi</strong> of your customer acquisition and advertising. Find the bottlenecks holding your business back—and where to focus for sustainable growth.</p>
        <a href="#application" className="mt-6 inline-flex min-h-14 items-center justify-center gap-2 rounded-xl bg-primary px-6 font-bold text-white shadow-ios active:scale-[0.98]">Apply for a free session <ArrowRight className="h-5 w-5" /></a>
        <div className="mt-6 grid grid-cols-3 gap-3">{[[Timer, '30 minutes, 1-on-1'], [ShieldCheck, 'Completely free'], [Users, '8 businesses this week']].map(([Icon, text]) => { const I = Icon as typeof Timer; return <div key={String(text)} className="flex flex-col items-center gap-2 rounded-xl bg-white p-3 text-xs font-bold shadow-ios sm:text-sm"><I className="h-5 w-5 text-primary" />{String(text)}</div>; })}</div>
      </header>
      <div className="mt-10 grid items-start gap-7 lg:grid-cols-[0.85fr_1.15fr]">
        <div className="space-y-6">
          <section className="rounded-2xl bg-white p-6 shadow-ios"><h2 className="text-xl font-bold">What we’ll look at</h2><ol className="mt-5 space-y-5">{[
            ['Your first impression', 'Does your website or business page build trust—or lose people before they contact you?'],
            ['Your customer acquisition', 'Where do clients come from today, and can those channels support your 2027 goals?'],
            ['Your advertising', 'Are your ads bringing real inquiries and clients? What needs to change for your business?'],
          ].map(([title, text], i) => <li key={title} className="flex gap-3"><span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary font-bold text-white">{i + 1}</span><div><h3 className="font-bold">{title}</h3><p className="mt-1 text-sm leading-6">{text}</p></div></li>)}</ol></section>
          <section className="rounded-2xl bg-neutral-900 p-6 text-white"><h2 className="text-xl font-bold">Meet Ali Lotfi</h2><p className="mt-3 leading-7">I work with business owners in the US and Canada on customer acquisition systems and advertising. My focus is real results—not motivational talk or follower counts.</p></section>
          <section className="rounded-2xl bg-orange-50 p-6"><h2 className="text-xl font-bold">Only 8 businesses this week</h2><p className="mt-3 leading-7">There’s no fee, but availability is very limited. I personally review and select applications. Applying does not guarantee a session.</p><p className="mt-3 text-sm leading-6">For active businesses with real services and customers—not businesses still at the idea stage.</p></section>
        </div>
        <section id="application" className="scroll-mt-6 rounded-2xl bg-white p-5 shadow-ios sm:p-7">
          {whatsapp ? <div role="status" className="space-y-5"><CheckCircle2 className="h-10 w-10 text-primary" /><h2 className="text-2xl font-bold">Your application is complete</h2><p className="leading-7">Thank you for sharing your business details. Continue on WhatsApp and send your prepared message. Ali personally reviews applications and will arrange a time with the selected businesses.</p><a href={whatsapp} target="_blank" rel="noopener noreferrer" className="flex min-h-14 items-center justify-center rounded-xl bg-primary px-4 font-bold text-white">Continue on WhatsApp</a><p className="text-sm leading-6">If you haven’t sent your message yet, use this button to open it again. Applying does not guarantee one of this week’s eight free sessions.</p></div> : <>
          <h2 className="text-2xl font-bold">Apply for your free analysis</h2><p className="mt-2 text-sm leading-6">Tell us about your business so Ali can review your application.</p>
          <form onSubmit={submit} noValidate className="mt-6 space-y-5">
            <fieldset disabled={mutation.isPending} className="space-y-5">
            {[["name", "Full name", "text", "name"], ["email", "Email", "email", "email"], ["business", "Business name & niche", "text", "organization"]].map(([key, label, type, auto]) => <div key={key}><label htmlFor={`special-${key}`} className="text-sm font-bold">{label}</label><input id={`special-${key}`} name={key} type={type} autoComplete={auto} required maxLength={key === 'email' ? 254 : key === 'name' ? 100 : 150} defaultValue={key === 'email' ? decodeAuditEmailParam(params.get('e')) : ''} className={inputClass} aria-invalid={!!errors[key]} />{fieldError(key)}</div>)}
            {AUDIT_QUESTION_KEYS.map(key => <fieldset key={key}><legend className="text-sm font-bold">{AUDIT_QUESTIONS[key].en}{key === 'revenue' && ' (USD)'}</legend><div className="mt-2 grid gap-2 sm:grid-cols-2">{AUDIT_QUESTIONS[key].options.map(o => <label key={o.value} className="flex min-h-12 cursor-pointer items-center gap-3 rounded-xl border border-neutral-200 p-3 text-sm has-[:checked]:border-primary has-[:checked]:bg-orange-50"><input type="radio" name={key} value={o.value} className="h-4 w-4 accent-primary" required /><span>{o.en}</span></label>)}</div>{fieldError(key)}</fieldset>)}
            <div><label htmlFor="special-question" className="text-sm font-bold">What is the one question you want answered to break through your business ceiling? (Optional)</label><textarea id="special-question" name="mainQuestion" rows={3} maxLength={600} className={inputClass} />{fieldError('mainQuestion')}</div>
            <div><label htmlFor="special-phone" className="text-sm font-bold">Mobile number (Optional)</label><input id="special-phone" name="phone" type="tel" autoComplete="tel" placeholder="+1 (555) 555-5555" maxLength={40} className={inputClass} aria-invalid={!!errors.phone} /><p className="mt-1 text-xs leading-5">US or Canada. Only needed if you choose SMS updates below.</p>{fieldError('phone')}</div>
            <div className="rounded-xl bg-neutral-50 p-4"><label className="flex min-h-12 cursor-pointer items-start gap-3 text-sm leading-6"><input type="checkbox" checked={consent} onChange={e => setConsent(e.target.checked)} className="mt-1 h-5 w-5 shrink-0 accent-primary" /><span><strong>Optional SMS updates</strong><br />{SMS_CONSENT_TEXT}</span></label><p className="mt-3 text-sm"><Link to="/privacy" className="font-semibold underline">Privacy Policy</Link> · <Link to="/sms-terms" className="font-semibold underline">SMS Terms</Link></p><p className="mt-2 text-xs leading-5">You can apply without agreeing to SMS. Text messaging is not active yet.</p></div>
            <div aria-hidden="true" className="hidden"><label>Leave empty<input name="trap" value={trap} onChange={e => setTrap(e.target.value)} tabIndex={-1} autoComplete="off" /></label></div>
            </fieldset>
            {mutation.isError && <p role="alert" className="text-sm text-destructive">Your application could not be saved. Please try again.</p>}
            <button disabled={mutation.isPending} type="submit" className="min-h-14 w-full rounded-xl bg-primary px-3 font-bold text-white shadow-ios active:scale-[0.98] disabled:opacity-60">{mutation.isPending ? 'Saving your application…' : 'Submit my application'}</button>
            <p className="text-center text-xs leading-6">Free sessions for 8 businesses this week. Every application is personally reviewed.</p>
          </form></>}
        </section>
      </div>
      <footer className="mt-10 text-center text-sm">Ladybosslook LLC · <Link to="/privacy" className="underline">Privacy Policy</Link> · <Link to="/terms" className="underline">Terms</Link> · <a href="mailto:support@ladybosslook.com" className="underline">Contact</a></footer>
    </main>
  </div>;
}
