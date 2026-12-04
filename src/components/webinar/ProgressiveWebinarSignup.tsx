import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { z } from "zod";
import { ChevronLeft, Mail } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { trackWebinarLead } from "@/lib/metaCapi";
import { getDeviceTimezone } from "@/lib/regionRestrictions";
import { buildWebinarThankYouUrl } from "@/lib/webinarSupportMessage";
import { createWebinarRegistrationAccessToken, hashWebinarRegistrationAccessToken } from "@/lib/webinarRegistrationAccess";
import type { WebinarRoundRow } from "@/lib/webinarRounds";

const emailSchema = z.string().trim().email("ایمیل معتبر نیست").max(254);
const nameSchema = z.string().trim().min(2, "نام را کامل وارد کنید").max(100);

const faDigits = (s: string) => s.replace(/\d/g, (d) => "۰۱۲۳۴۵۶۷۸۹"[Number(d)]);

function laTime(d: Date) {
  return new Intl.DateTimeFormat("en-US", { timeZone: "America/Los_Angeles", hour: "numeric", minute: "2-digit" }).format(d);
}
function localTime(d: Date) {
  return new Intl.DateTimeFormat("en-US", { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZoneName: "short" }).format(d);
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
        state: { igAdsRegistrationCompleted: true, email: clean, roundId, name: parsed.data, accessToken: token },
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

  return (
    <div dir="rtl" className="mt-2 rounded-2xl border-2 border-rose-200 bg-white p-5 text-right shadow-sm">
      <div className="mb-4">
        <div className="mb-1.5 flex items-center justify-between text-[11px] font-bold text-neutral-600">
          <span>مرحله {faDigits(String(current))} از {faDigits(String(total))}</span>
          <span dir="ltr">Step {current} of {total}</span>
        </div>
        <div className="h-2 overflow-hidden rounded-full bg-rose-100">
          <div className="h-full rounded-full bg-rose-500 transition-all duration-500" style={{ width: `${(current / total) * 100}%` }} />
        </div>
      </div>

      {step === 1 && (
        <form onSubmit={submitEmail} className="space-y-3">
          <p className="text-base font-bold text-neutral-900">ایمیل‌تان را وارد کنید تا لینک وبینار را بگیرید</p>
          <label className="flex items-center gap-2 rounded-xl border-2 border-neutral-200 bg-white px-3 focus-within:border-rose-400">
            <Mail className="h-5 w-5 shrink-0 text-rose-500" />
            <input
              type="email" inputMode="email" autoComplete="email" dir="ltr"
              aria-label="Email" placeholder="you@email.com"
              value={email} onChange={(e) => setEmail(e.target.value)}
              className="h-12 w-full bg-transparent text-left text-base outline-none"
            />
          </label>
          {error && <p className="text-xs font-semibold text-rose-600">{error}</p>}
          <button type="submit" disabled={busy} className="h-12 w-full rounded-xl bg-rose-500 text-base font-bold text-white shadow-ios active:scale-[0.98] disabled:opacity-60">
            {busy ? "..." : "ادامه ←"}
          </button>
          <p className="text-center text-[11px] text-neutral-500">🔒 این جلسه بازپخش ندارد و ظرفیت لایو محدود است.</p>
        </form>
      )}

      {step === 2 && (
        <div className="space-y-3">
          <p className="text-base font-bold text-neutral-900">✅ ایمیل ثبت شد! کدام سانس برایتان بهتر است؟</p>
          {rounds.map((r, i) => {
            const d = r.first_session_date ? new Date(r.first_session_date) : null;
            return (
              <button
                key={r.id} type="button" disabled={busy} onClick={() => pickRound(r)}
                className="w-full rounded-xl border-2 border-orange-300 bg-white p-4 text-right shadow-[0_4px_12px_rgba(0,0,0,0.10)] active:scale-[0.98] active:bg-orange-50 disabled:opacity-60"
              >
                <div className="flex items-center justify-between">
                  <span className="text-base font-bold text-neutral-900">{i === 0 ? "☀️ سانس اول" : i === 1 ? "🌤️ سانس دوم" : `سانس ${faDigits(String(i + 1))}`}</span>
                  <span className="inline-flex items-center gap-1 rounded-full bg-orange-500 px-3 py-1.5 text-xs font-bold text-white">
                    انتخاب <ChevronLeft className="h-3.5 w-3.5" />
                  </span>
                </div>
                {d && (
                  <div dir="ltr" className="mt-2 text-left">
                    <p className="text-sm font-bold text-emerald-700">🕒 {localTime(d)}</p>
                    <p className="text-xs text-neutral-600">LA: {laTime(d)} PT</p>
                  </div>
                )}
              </button>
            );
          })}
        </div>
      )}

      {step === 3 && (
        <form onSubmit={submitDetails} className="space-y-3">
          <p className="text-base font-bold text-neutral-900">آخرین قدم! 🎯</p>
          <p className="text-sm leading-6 text-neutral-700">برای اینکه استاد علی در وبینار مثال‌های واقعی از بیزینس شما بزند، نام و نوع بیزینس‌تان را بنویسید:</p>
          <input
            aria-label="نام" placeholder="نام شما" autoComplete="name"
            value={name} onChange={(e) => setName(e.target.value)}
            className="h-12 w-full rounded-xl border-2 border-neutral-200 px-3 text-base outline-none focus:border-rose-400"
          />
          <input
            aria-label="بیزینس" placeholder="نوع بیزینس (مثلاً سالن زیبایی، رستوران...)"
            value={business} onChange={(e) => setBusiness(e.target.value)} maxLength={120}
            className="h-12 w-full rounded-xl border-2 border-neutral-200 px-3 text-base outline-none focus:border-rose-400"
          />
          {error && <p className="text-xs font-semibold text-rose-600">{error}</p>}
          <button type="submit" disabled={busy} className="h-12 w-full rounded-xl bg-rose-500 text-base font-bold text-white shadow-ios active:scale-[0.98] disabled:opacity-60">
            {busy ? "..." : "تکمیل ثبت‌نام ✅"}
          </button>
        </form>
      )}
    </div>
  );
}
