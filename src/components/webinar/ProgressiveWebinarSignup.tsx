import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { z } from "zod";
import { Mail } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { trackWebinarLead } from "@/lib/metaCapi";
import { getDeviceTimezone } from "@/lib/regionRestrictions";
import { buildWebinarThankYouUrl } from "@/lib/webinarSupportMessage";
import { createWebinarRegistrationAccessToken, hashWebinarRegistrationAccessToken } from "@/lib/webinarRegistrationAccess";
import type { WebinarRoundRow } from "@/lib/webinarRounds";

const emailSchema = z.string().trim().email("Please enter a valid email").max(254);
const nameSchema = z.string().trim().min(2, "Please enter your full name").max(100);

const faDigits = (s: string) => s.replace(/\d/g, (d) => "۰۱۲۳۴۵۶۷۸۹"[Number(d)]);

function laTime(d: Date) {
  return new Intl.DateTimeFormat("en-US", { timeZone: "America/Los_Angeles", hour: "numeric", minute: "2-digit" }).format(d);
}
function dayTime(d: Date) {
  return {
    time: new Intl.DateTimeFormat("en-US", { hour: "numeric", minute: "2-digit" }).format(d),
    day: new Intl.DateTimeFormat("en-US", { weekday: "short", month: "short", day: "numeric", timeZoneName: "short" }).format(d),
  };
}

interface Props {
  rounds: WebinarRoundRow[];
  fallbackRoundId: string | null;
  regSource: string;
  slug: string;
  basePath: string;
  metaEvent: string;
  metaContentName: string;
}

type Step = 1 | 2 | 3;

/** Email → session → name & business. Each step is saved right away so a visitor who stops early is still a lead. */
export default function ProgressiveWebinarSignup({ rounds, fallbackRoundId, regSource, slug, basePath, metaEvent, metaContentName }: Props) {
  const navigate = useNavigate();
  const { toast } = useToast();
  const [step, setStep] = useState<Step>(1);
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [business, setBusiness] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [token, setToken] = useState("");
  const [roundId, setRoundId] = useState<string | null>(rounds[0]?.id ?? fallbackRoundId);
  const needsChoice = rounds.length > 1;

  const remember = (extra: Record<string, unknown>) => {
    try {
      const prev = JSON.parse(localStorage.getItem(regSource) || "{}");
      localStorage.setItem(regSource, JSON.stringify({ ...prev, ...extra }));
    } catch {}
  };

  const update = async (patch: Record<string, string>) => {
    const { data, error } = await supabase.functions.invoke("update-webinar-registration", {
      body: { email: email.trim().toLowerCase(), source: regSource, accessToken: token, ...patch },
    });
    if (error || !data?.ok) throw error || new Error("update failed");
  };

  const sendConfirmation = (rid: string | null) => {
    supabase.functions
      .invoke("send-sixtraps-confirmation", {
        body: {
          name: "دوست",
          email: email.trim().toLowerCase(),
          programSlug: slug,
          prereqUrl: buildWebinarThankYouUrl(basePath, rid ?? undefined, email.trim().toLowerCase(), token),
          sources: [regSource],
          ...(rid ? { roundId: rid } : {}),
        },
      })
      .catch((e) => console.error("confirmation email error", e));
  };

  const fail = () => toast({ title: "خطا", description: "مشکلی پیش آمد. لطفاً دوباره تلاش کنید.", variant: "destructive" });

  async function submitEmail(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    const parsed = emailSchema.safeParse(email);
    if (!parsed.success) return setError(parsed.error.errors[0].message);
    setError("");
    setBusy(true);
    try {
      const clean = parsed.data.toLowerCase();
      const t = createWebinarRegistrationAccessToken();
      const hash = await hashWebinarRegistrationAccessToken(t);
      const { error } = await (supabase as any).from("form_submissions").insert({
        name: "", email: clean, phone: "", city: "", source: regSource,
        round_id: roundId, timezone: getDeviceTimezone(),
        meta: { registration_access_token_hash: hash, signup_step: "email" },
      });
      if (error) throw error;
      setToken(t);
      trackWebinarLead({ customEvent: metaEvent, contentName: metaContentName, email: clean, name: "" });
      remember({ email: clean, roundId, accessToken: t });
      if (needsChoice) setStep(2);
      else {
        // Single session: the token state isn't set yet inside this call, so send with t.
        supabase.functions.invoke("send-sixtraps-confirmation", {
          body: { name: "دوست", email: clean, programSlug: slug, prereqUrl: buildWebinarThankYouUrl(basePath, roundId ?? undefined, clean, t), sources: [regSource], ...(roundId ? { roundId } : {}) },
        }).catch(() => {});
        setStep(3);
      }
    } catch (err) {
      console.error(err);
      fail();
    } finally {
      setBusy(false);
    }
  }

  async function pickRound(r: WebinarRoundRow) {
    if (busy || !r.id) return;
    setBusy(true);
    try {
      await update({ roundId: r.id });
      setRoundId(r.id);
      remember({ roundId: r.id });
      sendConfirmation(r.id);
      setStep(3);
    } catch (err) {
      console.error(err);
      fail();
    } finally {
      setBusy(false);
    }
  }

  async function submitDetails(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    const parsed = nameSchema.safeParse(name);
    if (!parsed.success) return setError(parsed.error.errors[0].message);
    setError("");
    setBusy(true);
    try {
      await update({ name: parsed.data, business: business.trim().slice(0, 120) });
      const clean = email.trim().toLowerCase();
      remember({ name: parsed.data, business: business.trim() });
      const url = new URL(buildWebinarThankYouUrl(basePath, roundId ?? undefined, clean, token));
      navigate(`${url.pathname}${url.search}`, {
        state: { igAdsRegistrationCompleted: true, email: clean, roundId, name: parsed.data, business: business.trim(), accessToken: token },
      });
    } catch (err) {
      console.error(err);
      fail();
    } finally {
      setBusy(false);
    }
  }

  const total = needsChoice ? 3 : 2;
  const current = step === 3 && !needsChoice ? 2 : step;

  const input = "min-h-[48px] w-full rounded-xl border border-neutral-300 bg-white px-4 text-base text-neutral-900 outline-none focus:border-rose-500";
  const cta = "min-h-[52px] w-full rounded-xl bg-gradient-to-l from-rose-500 to-amber-500 text-base font-bold text-white shadow-md transition active:scale-[0.98] disabled:opacity-60";

  return (
    <div dir="ltr" className="mt-2 space-y-4 rounded-2xl border-2 border-rose-200 bg-white p-5 text-left shadow-sm">
      <div className="flex items-center justify-center gap-2 whitespace-nowrap">
        <h2 className="text-base font-semibold text-neutral-900">🎁 Free Registration 🎁</h2>
        <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2.5 py-1 text-[10px] font-bold text-rose-600">
          <span className="relative flex h-2 w-2">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-rose-400 opacity-75" />
            <span className="relative inline-flex h-2 w-2 rounded-full bg-rose-500" />
          </span>
          🔥 Free seats are limited
        </span>
      </div>
      <div>
        <p className="mb-1.5 text-[11px] font-bold text-neutral-600">Step {current} of {total}</p>
        <div className="h-2 overflow-hidden rounded-full bg-rose-100">
          <div className="h-full rounded-full bg-gradient-to-r from-rose-500 to-amber-500 transition-all duration-500" style={{ width: `${(current / total) * 100}%` }} />
        </div>
      </div>

      {step === 1 && (
        <form onSubmit={submitEmail} className="space-y-4">
          <div>
            <label htmlFor="pw-email" className="mb-1 block text-sm font-medium text-neutral-800">Email</label>
            <div className="relative">
              <Mail className="pointer-events-none absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-rose-500" />
              <input id="pw-email" type="email" inputMode="email" autoComplete="email" placeholder="you@example.com"
                value={email} onChange={(e) => setEmail(e.target.value)} maxLength={254} className={`${input} pl-11`} />
            </div>
            {error && <p className="mt-1 text-xs text-rose-600">{error}</p>}
          </div>
          <button type="submit" disabled={busy} className={cta}>{busy ? "Saving..." : "Continue →"}</button>
          <p className="text-center text-[11px] font-semibold leading-5 text-rose-600">🔒 Seats are limited. No recording will be shared.</p>
        </form>
      )}

      {step === 2 && (
        <div className="space-y-3">
          <div className="rounded-xl bg-emerald-50 px-3 py-2 text-center">
            <p className="text-sm font-bold text-emerald-700">✅ Email saved · ایمیل شما ثبت شد</p>
          </div>
          <div className="text-center">
            <p className="text-lg font-extrabold text-neutral-900">Choose your session</p>
            <p dir="rtl" className="text-base font-bold text-neutral-900">کدوم سانس براتون بهتره؟</p>
            <p className="mt-1 text-xs text-neutral-500">Times are in your local time · ساعت‌ها به وقت محلی شما</p>
          </div>
          {rounds.map((r, i) => {
            const d = r.first_session_date ? new Date(r.first_session_date) : null;
            return (
              <button key={r.id} type="button" disabled={busy} onClick={() => pickRound(r)}
                className="flex w-full items-center gap-3 rounded-2xl border-2 border-orange-300 bg-white p-4 text-left shadow-ios active:scale-[0.98] active:bg-orange-50 disabled:opacity-60">
                <span className="text-3xl">{i === 0 ? "☀️" : "🌤️"}</span>
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-bold uppercase tracking-wide text-orange-600">
                    Session {i + 1} · <span dir="rtl">سانس {faDigits(String(i + 1))}</span>
                  </p>
                  {d && (
                    <>
                      <p className="text-2xl font-extrabold leading-tight text-neutral-900">{dayTime(d).time}</p>
                      <p className="text-[11px] text-neutral-500">(Your local time: {(Intl.DateTimeFormat().resolvedOptions().timeZone || "").split("/").pop()?.replace(/_/g, " ")})</p>
                      <p className="whitespace-nowrap text-sm font-bold text-neutral-900">{new Intl.DateTimeFormat("en-US", { weekday: "long", month: "long", day: "numeric" }).format(d)}</p>
                      <p className="text-xs text-neutral-600">PST · LA {laTime(d)}</p>
                    </>
                  )}
                </div>
                <span className="inline-flex shrink-0 flex-col items-center rounded-xl bg-orange-500 px-3 py-2 text-xs font-bold leading-4 text-white">
                  Select<span dir="rtl">انتخاب</span>
                </span>
              </button>
            );
          })}
        </div>
      )}

      {step === 3 && (
        <form onSubmit={submitDetails} className="space-y-4">
          <div>
            <p className="text-base font-bold text-neutral-900">Last step! 🎯</p>
            <p className="text-sm leading-6 text-neutral-600">Tell us about your business so Ali can use real examples in the live webinar.</p>
          </div>
          <div>
            <label htmlFor="pw-name" className="mb-1 block text-sm font-medium text-neutral-800">Full Name</label>
            <input id="pw-name" autoComplete="name" placeholder="e.g. Sara Ahmadi" dir="auto" value={name} onChange={(e) => setName(e.target.value)} maxLength={100} className={input} />
            {error && <p className="mt-1 text-xs text-rose-600">{error}</p>}
          </div>
          <div>
            <label htmlFor="pw-biz" className="mb-1 block text-sm font-medium text-neutral-800">Your Business</label>
            <input id="pw-biz" placeholder="e.g. Beauty salon, restaurant..." dir="auto" value={business} onChange={(e) => setBusiness(e.target.value)} maxLength={120} className={input} />
          </div>
          <button type="submit" disabled={busy} className={cta}>{busy ? "Registering..." : "Complete Registration ✅"}</button>
          <p className="text-center text-[11px] leading-5 text-neutral-500">The webinar link and reminders will be sent to your email.</p>
        </form>
      )}
    </div>
  );
}
