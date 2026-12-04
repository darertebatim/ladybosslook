import { useState, useEffect, useMemo, useRef } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { resolveWebinarRound, listActiveWebinarRounds, getWebinarRoundRouting, inferWebinarSideFromTimezone, type WebinarRoundRow } from "@/lib/webinarRounds";

import { z } from "zod";
import { ArrowDown, ChevronLeft, Play } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { SEOHead } from "@/components/SEOHead";
import { TrackedIframe, TrackedVideo } from "@/components/TrackedIframe";
import { youtubeId } from "@/pages/StartAdsLanding";
import { formatLocalDateTime } from "@/lib/sixtrapsCalendar";
import { trackWebinarLead } from "@/lib/metaCapi";
import { isIranTimezone, getDeviceTimezone } from "@/lib/regionRestrictions";
import { useWaitlistLeadCampaigns, useSlotChoiceLeadCampaigns, usePickRoundsLeadCampaigns } from "@/hooks/useLeadCampaignStatus";
import WebinarWaitlistBox from "@/components/WebinarWaitlistBox";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import ProgressiveWebinarSignup from "@/components/webinar/ProgressiveWebinarSignup";
import type { DedicatedWebinar } from "@/lib/dedicatedWebinars";
import { buildWebinarThankYouUrl } from "@/lib/webinarSupportMessage";
import {
  createWebinarRegistrationAccessToken,
  hashWebinarRegistrationAccessToken,
} from "@/lib/webinarRegistrationAccess";



const PROGRAM_SLUG = "igadsfree";

const schema = z.object({
  name: z.string().trim().min(2, "نام را کامل وارد کنید").max(100),
  email: z.string().trim().email("ایمیل معتبر نیست").max(255),
});

const fa = (n: number) => String(n).padStart(2, "0").replace(/\d/g, (d) => "۰۱۲۳۴۵۶۷۸۹"[Number(d)]);

/** Farsi digits without zero padding (for counts like "۲ سانس"). */
const faNum = (n: number) => String(n).replace(/\d/g, (d) => "۰۱۲۳۴۵۶۷۸۹"[Number(d)]);

const FA_WEEKDAYS: Record<string, string> = {
  Saturday: "شنبه",
  Sunday: "یکشنبه",
  Monday: "دوشنبه",
  Tuesday: "سه‌شنبه",
  Wednesday: "چهارشنبه",
  Thursday: "پنجشنبه",
  Friday: "جمعه",
};

/** Persian weekday name of a session, in Los Angeles time. */
function faWeekday(date: Date): string {
  try {
    const en = new Intl.DateTimeFormat("en-US", {
      timeZone: "America/Los_Angeles",
      weekday: "long",
    }).format(date);
    return FA_WEEKDAYS[en] || "";
  } catch {
    return "";
  }
}

function WebinarCountdown({ startUtc }: { startUtc: Date }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  const diff = startUtc.getTime() - now;
  if (diff <= 0) {
    return (
      <p className="text-xs font-bold text-rose-600">وبینار شروع شده است!</p>
    );
  }

  const days = Math.floor(diff / 86400000);
  const hours = Math.floor((diff % 86400000) / 3600000);
  const minutes = Math.floor((diff % 3600000) / 60000);
  const seconds = Math.floor((diff % 60000) / 1000);

  const items = [
    { v: days, l: "روز" },
    { v: hours, l: "ساعت" },
    { v: minutes, l: "دقیقه" },
    { v: seconds, l: "ثانیه" },
  ];

  return (
    <div className="mx-auto max-w-xs">
      <div dir="ltr" className="flex items-center justify-center gap-2">
        <ArrowDown className="h-5 w-5 animate-bounce text-rose-500" />
        {items.map((it) => (
          <div
            key={it.l}
            className="min-w-[58px] rounded-2xl bg-white px-2 py-2 shadow-sm ring-1 ring-rose-100"
          >
            <div className="text-xl font-extrabold tabular-nums text-rose-600">{fa(it.v)}</div>
            <div className="text-[10px] font-semibold text-neutral-500">{it.l}</div>
          </div>
        ))}
        <ArrowDown className="h-5 w-5 animate-bounce text-rose-500" />
      </div>
    </div>
  );
}

function laTimeLabel(d: Date): string {
  return new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Los_Angeles",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  }).format(d);
}

function localTimeLabels(d: Date): { date: string; time: string } {
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || "";
    const city = tz.includes("/") ? tz.split("/").pop()!.replace(/_/g, " ") : tz;
    const zonePrefix: Record<string, string> = {
      "America/Los_Angeles": "Pacific",
      "America/Vancouver": "Pacific",
      "America/New_York": "Eastern",
      "America/Toronto": "Eastern",
      "America/Chicago": "Central",
      "America/Denver": "Mountain",
    };
    const date = new Intl.DateTimeFormat("en-US", {
      weekday: "long",
      month: "long",
      day: "numeric",
      year: "numeric",
    }).format(d);
    const time = new Intl.DateTimeFormat("en-US", {
      hour: "numeric",
      minute: "2-digit",
      hour12: true,
    }).format(d);
    const location = [zonePrefix[tz], city].filter(Boolean).join(" / ");
    return { date, time: `${time}${location ? ` (${location} Time)` : ""}` };
  } catch {
    return { date: "", time: "" };
  }
}

/** English "your local time" line: city (zone) · date · time. */
function enLocalLine(d: Date): string {
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || "";
    const city = tz.includes("/") ? tz.split("/").pop()!.replace(/_/g, " ") : tz;
    const zone =
      new Intl.DateTimeFormat("en-US", {
        timeZone: tz || undefined,
        timeZoneName: "short",
      })
        .formatToParts(d)
        .find((p) => p.type === "timeZoneName")?.value || "";
    const date = new Intl.DateTimeFormat("en-US", {
      weekday: "long",
      month: "long",
      day: "numeric",
      year: "numeric",
    }).format(d);
    const time = new Intl.DateTimeFormat("en-US", {
      hour: "numeric",
      minute: "2-digit",
      hour12: true,
    }).format(d);
    const where = city ? `${city}${zone ? ` (${zone})` : ""}` : zone;
    return [where, date, time].filter(Boolean).join(" · ");
  } catch {
    return "";
  }
}

/** Small "starts in" countdown shown under each session option. */
function MiniCountdown({ startUtc }: { startUtc: Date }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  const diff = startUtc.getTime() - now;
  if (diff <= 0) {
    return <p dir="rtl" className="mt-2 text-[11px] font-bold text-rose-600">این جلسه شروع شده است</p>;
  }

  const days = Math.floor(diff / 86400000);
  const hours = Math.floor((diff % 86400000) / 3600000);
  const minutes = Math.floor((diff % 3600000) / 60000);
  const seconds = Math.floor((diff % 60000) / 1000);
  const clock = `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`
    .replace(/\d/g, (d) => "۰۱۲۳۴۵۶۷۸۹"[Number(d)]);

  return (
    <div dir="ltr" className="mt-2 flex flex-wrap items-center justify-start gap-1 text-left text-[11px] font-bold text-rose-600">
      <span aria-hidden="true">⏳</span>
      <span dir="rtl">تا شروع:</span>
      {days > 0 && <span dir="rtl">{fa(days)} روز و</span>}
      <span dir="ltr" className="tabular-nums">{clock}</span>
    </div>
  );
}


export default function IgAdsLanding({ basePath = "/l/igadsfree", campaign }: { basePath?: string; campaign?: DedicatedWebinar } = {}) {
  const isAli = !campaign && basePath === "/l/aliagads";
  const slug = campaign?.slug ?? PROGRAM_SLUG;
  const campaignId = campaign ? campaign.campaignKey ?? campaign.slug : null;
  const routingKey = campaign ? campaignId : isAli ? "aliagads" : PROGRAM_SLUG;
  const campaignKey = campaign ? campaignId : isAli ? "aliagads" : "igads";
  const roundStorageKey = campaign ? `${campaignId}_round_assignment` : isAli ? "aliagads_round_assignment" : "igadsfree_round_assignment";
  const regSource = campaign?.regSource ?? (isAli ? "aliagads_registration" : "igads_registration");
  const waitlistSource = campaign?.waitlistSource ?? (isAli ? "aliagads_waitlist" : "igads_waitlist");
  const metaEvent = campaign?.metaEvent ?? "IGAdsFreeLead";
  const metaContentName = campaign?.metaContentName ?? "Instagram Ads Webinar Registration";
  const defaultTitle = campaign?.defaultTitle ?? "وبینار جذب مشتری با اینستاگرام ادز";
  const dc = campaign?.igadsClone ? undefined : campaign;
  /** Test page: email → session → name & business, each step saved right away. */
  const progressive = campaignKey === "igfreewebinarali";
  const [signupOpen, setSignupOpen] = useState(false);
  /** Every dedicated campaign (including the /l/igfreewebinar clone) shows its own webinar name. */
  const ownTitle = campaign ? defaultTitle : "";
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const roundParam = searchParams.get("round");

  const { toast } = useToast();
  const blockedRegion = useMemo(() => isIranTimezone(), []);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [cover, setCover] = useState<string>("");
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [playing, setPlaying] = useState(false);
  const [programTitle, setProgramTitle] = useState<string>(defaultTitle);
  const [webinar, setWebinar] = useState<{
    title: string;
    startUtc: Date;
    durationMinutes: number;
    meetUrl: string;
  } | null>(null);
  const formRef = useRef<HTMLFormElement | null>(null);
  const [roundId, setRoundId] = useState<string | null>(null);
  const [needsRoundChoice, setNeedsRoundChoice] = useState(false);
  const [roundOptions, setRoundOptions] = useState<WebinarRoundRow[]>([]);
  const [noUpcomingWebinar, setNoUpcomingWebinar] = useState(false);
  const { waitlist } = useWaitlistLeadCampaigns();
  const waitlistMode = waitlist.includes(campaignKey) || noUpcomingWebinar;
  const { slotChoice, isLoading: slotLoading } = useSlotChoiceLeadCampaigns();
  const letUserPick = slotChoice.includes(campaignKey);
  const { pickRounds, isLoading: pickLoading } = usePickRoundsLeadCampaigns();
  const chosenPickRounds = pickRounds[campaignKey] ?? [];

  // Recommend the session that fits the visitor's timezone side
  // (East = earlier UTC start, West = later UTC start).
  const recommendedRoundId = useMemo(() => {
    if (roundOptions.length < 2) return null;
    const side = inferWebinarSideFromTimezone(getDeviceTimezone());
    if (!side || side === "europe") return null;
    const sorted = [...roundOptions]
      .filter((r) => r.first_session_date)
      .sort((a, b) => new Date(a.first_session_date!).getTime() - new Date(b.first_session_date!).getTime());
    if (!sorted.length) return null;
    return side === "east" ? sorted[0].id : sorted[sorted.length - 1].id;
  }, [roundOptions]);

  // Weekday shown in the scarcity line — only when every session is on the
  // same day, so it never claims a day that doesn't match the cards.
  const sessionsDayLabel = useMemo(() => {
    const days = roundOptions
      .filter((r) => r.first_session_date)
      .map((r) => faWeekday(new Date(r.first_session_date!)))
      .filter(Boolean);
    if (!days.length) return "";
    return days.every((d) => d === days[0]) ? days[0] : "";
  }, [roundOptions]);


  useEffect(() => {
    if (slotLoading || pickLoading) return;
    (async () => {
      // Single-round mode: every visitor is locked into one round (a ?round= link still wins).
      const lockRouting = await getWebinarRoundRouting(routingKey);
      const lockedRound = lockRouting?.locked_round_number ?? null;
      const isLocked = lockedRound !== null && !roundParam;

      // Slot-choice mode: visitors pick their own session (timezone routing stays
      // available, it's just bypassed while this mode is on).
      if (!isLocked && letUserPick && !roundParam) {
        const { data: progA } = await (supabase as any)
          .from("program_catalog")
          .select("title, video_url, cover_image_url")
          .eq("slug", slug)
          .maybeSingle();
        if (progA?.title) setProgramTitle(progA.title);
        if (progA?.cover_image_url) setCover(progA.cover_image_url);
        if (progA?.video_url) setVideoUrl(progA.video_url);

        // Only the rounds the admin chose for this page (none chosen = all active rounds).
        const upcoming = (await listActiveWebinarRounds(slug)).filter(
          (r) =>
            r.first_session_date &&
            new Date(r.first_session_date).getTime() > Date.now() &&
            (!chosenPickRounds.length || chosenPickRounds.includes(Number(r.round_number))),
        ).sort((a, b) => new Date(a.first_session_date!).getTime() - new Date(b.first_session_date!).getTime());
        if (upcoming.length) {
          setRoundOptions(upcoming);
          setNeedsRoundChoice(true);
        } else {
          setNoUpcomingWebinar(true);
        }
        return;
      }

      // 1. Pinned ?round= param always wins.
      // 2. Otherwise restore a previously saved assignment — but only if it
      //    still matches the current East/West routing, so admin routing
      //    changes always reach returning visitors.
      let effectiveRoundParam = roundParam || (isLocked ? String(lockedRound) : null);
      if (!effectiveRoundParam) {
        try {
          const saved = localStorage.getItem(roundStorageKey);
          if (saved) {
            const parsed = JSON.parse(saved);
            if (parsed.roundNumber) {
              const routing = await getWebinarRoundRouting(routingKey);
              const current = [
                routing?.east_round_number,
                routing?.west_round_number,
                routing?.europe_round_number,
              ].filter((n) => n !== null && n !== undefined);
              if (current.includes(Number(parsed.roundNumber))) {
                effectiveRoundParam = String(parsed.roundNumber);
              } else {
                localStorage.removeItem(roundStorageKey);
              }
            }
          }
        } catch {}
      }

      // 3. If still no pinned round, use device timezone to auto-assign.
      const timezone = !effectiveRoundParam ? getDeviceTimezone() : null;
      const round = await resolveWebinarRound(slug, effectiveRoundParam, timezone, routingKey);

      if (round?.id) {
        setRoundId(round.id);
        setNeedsRoundChoice(false);
      }

      const { data: prog } = await (supabase as any)
        .from("program_catalog")
        .select("title, video_url, cover_image_url")
        .eq("slug", slug)
        .maybeSingle();

      if (prog?.title) setProgramTitle(prog.title);
      if (prog?.cover_image_url) setCover(prog.cover_image_url);
      setVideoUrl(prog?.video_url ?? null);

      const isUpcoming =
        !!round?.first_session_date &&
        new Date(round.first_session_date).getTime() > Date.now();

      if (isUpcoming) {
        setWebinar({
          title: prog?.title || programTitle,
          startUtc: new Date(round!.first_session_date!),
          durationMinutes: round!.first_session_duration || 120,
          meetUrl: round!.google_meet_link || "",
        });
      } else if (isLocked) {
        // Locked round is over/closed — never offer other rounds; show the waitlist.
        setNoUpcomingWebinar(true);
      } else {
        // No upcoming session for this visitor — offer the other active rounds,
        // and fall back to the waitlist when nothing is scheduled at all.
        const rounds = (await listActiveWebinarRounds(slug)).filter(
          (r) => r.first_session_date && new Date(r.first_session_date).getTime() > Date.now(),
        ).sort((a, b) => new Date(a.first_session_date!).getTime() - new Date(b.first_session_date!).getTime());
        if (rounds.length && !effectiveRoundParam) {
          setRoundOptions(rounds);
          setNeedsRoundChoice(true);
        } else if (!rounds.length) {
          setNoUpcomingWebinar(true);
        }
      }
    })();
  }, [roundParam, letUserPick, slotLoading, pickLoading, chosenPickRounds.join(",")]);


  const localLabel = useMemo(
    () => (webinar ? formatLocalDateTime(webinar.startUtc) : ""),
    [webinar],
  );
  const isPF = dc?.slug === "powerfree";
  const faLocalLabel = useMemo(() => {
    if (!webinar) return "";
    const d = webinar.startUtc;
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    const date = new Intl.DateTimeFormat("fa-IR", { weekday: "long", day: "numeric", month: "long" }).format(d);
    const time = new Intl.DateTimeFormat("fa-IR", { hour: "numeric", minute: "2-digit" }).format(d);
    const city = (tz?.split("/").pop() || "").replace(/_/g, " ");
    void city; return `${date} | ساعت ${time}`;
  }, [webinar]);
  const enLocal = useMemo(
    () => (webinar ? enLocalLine(webinar.startUtc) : ""),
    [webinar],
  );
  const vid = useMemo(() => youtubeId(videoUrl ?? undefined), [videoUrl]);
  const directVideo = !vid && videoUrl ? videoUrl : null;

  function selectRound(round: WebinarRoundRow) {
    if (!round.id) return;
    if (round.round_number) {
      try {
        localStorage.setItem(
          roundStorageKey,
          JSON.stringify({ roundNumber: round.round_number, assignedAt: Date.now() }),
        );
      } catch {}
    }
    setNeedsRoundChoice(false);
    setRoundId(round.id);
    setWebinar({
      title: programTitle,
      startUtc: new Date(round.first_session_date!),
      durationMinutes: round.first_session_duration || 120,
      meetUrl: round.google_meet_link || "",
    });
    // Scroll down to the registration form once it mounts
    window.setTimeout(() => {
      formRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 120);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (submitting) return;
    const parsed = schema.safeParse({ name, email });
    if (!parsed.success) {
      const errs: Record<string, string> = {};
      parsed.error.errors.forEach((er) => {
        if (er.path[0]) errs[String(er.path[0])] = er.message;
      });
      setErrors(errs);
      return;
    }
    setErrors({});
    setSubmitting(true);
    try {
      const registrationAccessToken = createWebinarRegistrationAccessToken();
      const registrationAccessTokenHash = await hashWebinarRegistrationAccessToken(registrationAccessToken);
      const cleanEmail = parsed.data.email.toLowerCase();
      const effectiveRoundId = roundId || roundParam;
      const { error } = await (supabase as any).from("form_submissions").insert({
        name: parsed.data.name,
        email: cleanEmail,
        phone: "",
        city: "",
        source: regSource,
        round_id: effectiveRoundId,
        timezone: getDeviceTimezone(),
        meta: { registration_access_token_hash: registrationAccessTokenHash },
      });
      if (error) throw error;

      const thankYouUrl = buildWebinarThankYouUrl(
        basePath,
        effectiveRoundId ?? undefined,
        cleanEmail,
        registrationAccessToken,
      );

      trackWebinarLead({
        customEvent: metaEvent,
        contentName: metaContentName,
        email: cleanEmail,
        name: parsed.data.name,
      });

      supabase.functions
        .invoke("send-sixtraps-confirmation", {
          body: {
            name: parsed.data.name,
            email: cleanEmail,
            programSlug: slug,
            prereqUrl: thankYouUrl,
            sources: dc || isAli ? [regSource] : [regSource, "preigads_interest"],
            ...(effectiveRoundId ? { roundId: effectiveRoundId } : {}),
          },
        })
        .catch((err) => console.error("confirmation email error", err));

      try {
        localStorage.setItem(
          regSource,
          JSON.stringify({
            email: cleanEmail,
            roundId: effectiveRoundId,
            name: parsed.data.name,
            accessToken: registrationAccessToken,
          }),
        );
      } catch {}

      const thankYouTarget = new URL(thankYouUrl);
      navigate(`${thankYouTarget.pathname}${thankYouTarget.search}`, {
        state: {
          igAdsRegistrationCompleted: true,
          email: cleanEmail,
          roundId: effectiveRoundId,
          name: parsed.data.name,
          accessToken: registrationAccessToken,
        },
      });

    } catch (err) {
      console.error("submit error", err);
      toast({
        title: "خطا",
        description: "مشکلی پیش آمد. لطفاً دوباره تلاش کنید.",
        variant: "destructive",
      });
    } finally {
      setSubmitting(false);
    }
  }

  const videoBlock = cover && (vid || directVideo) ? (
<div className="overflow-hidden rounded-3xl bg-black shadow-lg">
              <div className="relative aspect-video w-full">
                {playing ? (
                  vid ? (
                    <TrackedIframe
                      className="absolute inset-0 h-full w-full"
                      src={`https://www.youtube.com/embed/${vid}?autoplay=1&rel=0`}
                      allow="autoplay; encrypted-media"
                      allowFullScreen
                      title={programTitle}
                    />
                  ) : (
                    <TrackedVideo
                      src={directVideo!}
                      title={programTitle}
                      controls
                      autoPlay
                      playsInline
                      preload="metadata"
                      className="absolute inset-0 h-full w-full"
                    />
                  )
                ) : (
                  <button
                    type="button"
                    onClick={() => setPlaying(true)}
                    aria-label="پخش ویدیو"
                    className="group absolute inset-0 h-full w-full"
                  >
                    <img src={cover} alt={programTitle} className="h-full w-full object-cover" />
                    <span className="absolute inset-0 bg-black/10 transition group-active:bg-black/25" />
                    <span className="absolute left-1/2 top-1/2 flex h-14 w-14 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-white/95 shadow-xl transition group-active:scale-95">
                      <Play className="h-6 w-6 translate-x-0.5 fill-rose-500 text-rose-500" />
                    </span>
                  </button>
                )}
              </div>
            </div>
  ) : null;

  return (
    <>
      <SEOHead
        title={ownTitle ? `${ownTitle} | Rilo` : "وبینار رایگان جذب مشتری با اینستاگرام ادز"}
        description={ownTitle ? `ثبت‌نام رایگان در ${ownTitle}.` : "در این وبینار رایگان یاد می‌گیرید چطور با تبلیغات اینستاگرام (Instagram Ads) مشتری واقعی جذب کنید."}
        locale="fa_IR"
      />
      <div
        dir="rtl"
        lang="fa"
        className="min-h-screen bg-gradient-to-b from-rose-50 via-white to-amber-50 font-farsi"
      >
        <main className="mx-auto w-full max-w-md px-4 pb-16 pt-6">
          {!isPF && videoBlock}{isPF ? null : cover && (vid || directVideo) ? null : cover ? (
            <div className="overflow-hidden rounded-3xl shadow-lg">
              <img
                src={cover}
                alt={ownTitle || "وبینار جذب مشتری با اینستاگرام ادز"}
                className="h-28 w-full object-cover object-top sm:h-32"
              />
            </div>
          ) : null}

          <section className="mt-6 space-y-3 text-center">
            <h1 className="text-2xl font-bold leading-tight text-neutral-900">
              🎁{campaign ? programTitle : "وبینار رایگان: جذب مشتری با اینستاگرام ادز"}
            </h1>
            {dc && !isPF && (
              <p className="text-[11px] font-bold text-neutral-500">{dc.hostLine}</p>
            )}
            {blockedRegion ? (
              <div className="mx-auto rounded-2xl border border-rose-200 bg-rose-50 p-4">
                <p className="text-sm font-bold leading-7 text-rose-700">
                  متأسفیم، این وبینار برای منطقه شما در دسترس نیست.
                </p>
                <p className="mt-1 text-xs leading-6 text-rose-600">
                  (کلاس زنده ساعت ۳ بامداد به وقت شما برگزار می‌شود)
                </p>
                <p dir="ltr" className="mt-2 text-[11px] leading-5 text-rose-500">
                  We're sorry, this webinar is not available for your region (the live class would be at 3 AM in your area).
                </p>
              </div>
            ) : waitlistMode ? null : progressive ? (
              <div className="mx-auto flex flex-col items-center gap-3">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-neutral-200 bg-white px-4 py-1.5 text-xs font-bold text-neutral-800 shadow-ios">🇺🇸 ویژه بیزینس‌های آمریکا و کانادا 🇨🇦</span>
                <p className="text-sm font-semibold leading-7 text-neutral-800">
                  فقط توی ۳ ماه گذشته بیشتر از <span className="font-extrabold text-rose-600">۲۰۰ تا بیزینس ایرانی</span> رو کمک کردم، از تبلیغات اینستاگرام مشتری جدید بسازن
                </p>
                {roundOptions[0]?.first_session_date && (
                  <div className="inline-flex flex-col items-center gap-0.5 rounded-2xl border border-orange-200 bg-orange-50 px-4 py-2 shadow-sm">
                    <span className="text-sm font-bold text-neutral-900">
                      📅 {new Intl.DateTimeFormat("fa-IR-u-ca-gregory", { weekday: "long", day: "numeric", month: "long" }).format(new Date(roundOptions[0].first_session_date))}
                      {roundOptions.length > 1 && <span className="text-rose-600"> · {faNum(roundOptions.length)} سانس زنده</span>}
                    </span>
                    <span dir="ltr" className="text-[11px] font-medium text-neutral-500">
                      {new Intl.DateTimeFormat("en-US", { weekday: "long", month: "long", day: "numeric" }).format(new Date(roundOptions[0].first_session_date))}
                      {roundOptions.length > 1 && ` · ${roundOptions.length} live sessions`}
                    </span>
                  </div>
                )}
              </div>
            ) : needsRoundChoice ? (
              <div className="mx-auto rounded-2xl border border-neutral-200 bg-white p-5 shadow-sm">
                <div className="mb-3 flex items-center justify-center gap-2">
                  <p className="text-sm font-bold text-neutral-900">زمان وبینار را انتخاب کنید</p>
                  <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-rose-500 px-2.5 py-1 text-[10px] font-bold text-white shadow-sm">
                    <span className="relative flex h-2 w-2">
                      <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-rose-300 opacity-75" />
                      <span className="relative inline-flex h-2 w-2 rounded-full bg-white" />
                    </span>
                    آخرین فرصت ثبت‌نام رایگان
                  </span>
                </div>
                <div className="mt-3 rounded-2xl border border-dashed border-orange-200 bg-orange-50/50 px-3 py-2.5">
                  <p className="text-center text-xs font-medium leading-6 text-neutral-700">
                    فقط <span className="font-bold text-orange-600">{faNum(roundOptions.length)} سانس زنده</span>
                    {sessionsDayLabel ? ` برای این ${sessionsDayLabel}` : ""} باقی‌مانده است.
                  </p>
                  <p className="mt-0.5 text-center text-[11px] leading-5 text-neutral-500">
                    {letUserPick
                      ? "لینک همان جلسه بلافاصله برایتان ایمیل می‌شود."
                      : "منطقه زمانی دستگاه شما شناسایی نشد. لطفاً جلسه‌ای که برایتان مناسب‌تر است را انتخاب کنید."}
                  </p>
                </div>
                <div className="mt-4 space-y-3">
                  {roundOptions.map((r, idx) => {
                    const sessionLabel = idx === 0 ? "سانس اول" : "سانس دوم";
                    return (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => selectRound(r)}
                      className="w-full rounded-xl border-2 border-orange-300 bg-white p-4 text-right shadow-[0_4px_12px_rgba(0,0,0,0.10)] transition-transform duration-150 active:scale-[0.98] active:bg-orange-50"
                    >
                      <div dir="ltr" className="pointer-events-none flex items-center justify-between">
                        {r.first_session_date ? (
                          <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 text-left">
                            <span className="font-semibold text-neutral-900" dir="rtl">
                              {sessionLabel}
                            </span>
                            <span className="text-sm text-neutral-600">
                              LA: {laTimeLabel(new Date(r.first_session_date))} PT
                            </span>
                          </div>
                        ) : <span />}
                        <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-orange-500 px-3 py-1.5 text-xs font-bold text-white shadow-sm">
                          <ChevronLeft className="h-3.5 w-3.5" />
                          انتخاب
                        </span>
                      </div>
                      {r.first_session_date && (
                        <div dir="ltr" className="mt-3 text-left text-base font-bold leading-6 text-emerald-700">
                          <div className="whitespace-nowrap">🕒 {localTimeLabels(new Date(r.first_session_date)).date}</div>
                          <div>{localTimeLabels(new Date(r.first_session_date)).time}</div>
                        </div>
                      )}
                      {r.first_session_date && (
                        <MiniCountdown startUtc={new Date(r.first_session_date)} />
                      )}
                      {recommendedRoundId === r.id && (
                        <span className="mt-2 inline-block rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700">
                          پیشنهاد ما برای منطقه شما
                        </span>
                      )}
                    </button>
                    );
                  })}
                </div>
              </div>
            ) : (
              <div className="mx-auto flex flex-col items-center gap-2">
                {webinar && !isPF && <WebinarCountdown startUtc={webinar.startUtc} />}
                {isPF && faLocalLabel ? (
                  <div className="flex flex-col items-center gap-1.5">
                    <div className="inline-flex items-center justify-center gap-2 rounded-full bg-emerald-500 px-4 py-2.5 text-center text-sm font-bold text-white shadow-sm">
                      🕒 وقت محلی شما: {faLocalLabel}
                    </div>
                    {enLocal && (
                      <div dir="ltr" className="rounded-full bg-emerald-50 px-3 py-1 text-center text-[11px] font-bold leading-4 text-emerald-800">
                        {enLocal}
                      </div>
                    )}
                  </div>
                ) : localLabel && (
                  <div dir="ltr" className="w-full max-w-sm rounded-2xl bg-emerald-500 px-5 py-3 text-center text-white shadow-sm">
                    <p className="text-xs font-semibold uppercase tracking-wide text-emerald-50">🕒 Your local time</p>
                    <p className="mt-0.5 text-3xl font-extrabold leading-tight">
                      {webinar && new Intl.DateTimeFormat("en-US", { hour: "numeric", minute: "2-digit" }).format(webinar.startUtc)}
                    </p>
                    <p className="text-base font-semibold">
                      {webinar && new Intl.DateTimeFormat("en-US", { weekday: "long", month: "long", day: "numeric", year: "numeric" }).format(webinar.startUtc)}
                    </p>
                    <p className="mt-0.5 text-xs font-medium text-emerald-50">
                      {(Intl.DateTimeFormat().resolvedOptions().timeZone || "").split("/").pop()?.replace(/_/g, " ")}
                    </p>
                  </div>
                )}
                {letUserPick && roundOptions.length > 1 && (
                  <button
                    type="button"
                    onClick={() => setNeedsRoundChoice(true)}
                    className="text-xs font-semibold text-neutral-600 underline underline-offset-4"
                  >
                    تغییر زمان جلسه
                  </button>
                )}
                <div className="flex flex-col items-center gap-1 text-sm font-semibold text-emerald-700">
                  <span>برای دریافت لینک وبینار، فرم زیر را پر کنید</span>
                  {!isPF && <span dir="ltr" className="text-xs font-medium text-emerald-600">Fill out the form below to receive the webinar link</span>}
                  <ArrowDown className="h-5 w-5 animate-bounce" />
                </div>
              </div>
            )}
          </section>

          {!blockedRegion && waitlistMode && (
            <WebinarWaitlistBox source={waitlistSource} />
          )}

          {progressive && !blockedRegion && !waitlistMode && (roundOptions.length > 0 || roundId) && (
            <>
              <div className="mt-2 flex flex-col items-center gap-2">
                <button
                  type="button"
                  onClick={() => setSignupOpen(true)}
                  className="min-h-[60px] w-full rounded-2xl bg-gradient-to-l from-rose-500 to-amber-500 px-5 text-lg font-extrabold text-white shadow-ios active:scale-[0.98]"
                >
                  🎟️ رزرو رایگان صندلی
                  <span dir="ltr" className="block text-xs font-semibold text-white/90">Reserve my free seat</span>
                </button>
                <p className="text-xs font-bold text-rose-600">🔥 رایگان · ظرفیت محدود · بدون بازپخش</p>
              </div>
              <Dialog open={signupOpen} onOpenChange={setSignupOpen}>
                <DialogContent className="max-h-[90vh] w-[calc(100%-1.5rem)] max-w-md overflow-y-auto overflow-x-hidden rounded-2xl p-3 grid-cols-1 pt-10">
                  <DialogTitle className="sr-only">Free webinar registration</DialogTitle>
                  <div className="min-w-0 w-full">
                    <ProgressiveWebinarSignup
                      rounds={roundOptions}
                      fallbackRoundId={roundId}
                      regSource={regSource}
                      slug={slug}
                      basePath={basePath}
                      metaEvent={metaEvent}
                      metaContentName={metaContentName}
                    />
                  </div>
                </DialogContent>
              </Dialog>
            </>
          )}

          {progressive && !blockedRegion && !waitlistMode && (
            <div className="mt-8 space-y-4 text-right">
              <div className="text-center">
                <span className="inline-block border-b-2 border-orange-300 pb-1 text-base font-extrabold leading-7 text-neutral-900">✨ 
                  مخصوص قوی‌ترین تکنیک‌های افزایش مشتری تو سال ۲۰۲۷
                </span>
                <p className="mt-3 text-base font-bold leading-8 text-neutral-900">
                  ⏱️ توی ۹۰ دقیقه یک راهنمای کامل می‌گیری برای بیزینس خودت، که چطور با تبلیغات تو اینستاگرام مشتری‌های جدید بسازی
                </p>
              </div>
              <div className="rounded-2xl bg-white p-4 shadow-sm">
                <p className="mb-2 text-sm font-bold text-rose-600">توی این وبینار زنده یاد می‌گیری:</p>
                <ul className="space-y-2 text-sm font-semibold leading-6 text-neutral-900">
                  <li>✅ چرا تبلیغات متا (اینستاگرام) قوی‌ترین روش جذب مشتری در ۲۰۲۷ است</li>
                  <li>✅ تله‌هایی که باعث می‌شود پول تبلیغ هدر برود و مشتری نیاید</li>
                  <li>✅ چرا دکمه Boost کافی نیست و یک تبلیغ برنده چطور ساخته می‌شود</li>
                  <li>✅ چطور پیشنهاد و پیامی بسازی که مشتری محلی واقعاً بخرد</li>
                  <li>✅ مثال‌های واقعی از بیزینس‌های ایرانی در آمریکا و کانادا</li>
                </ul>
              </div>
              <div className="rounded-2xl bg-white p-4 shadow-sm">
                <p className="mb-2 text-sm font-bold text-rose-600">این وبینار مخصوص توست اگر:</p>
                <ul className="space-y-2 text-sm leading-6 text-neutral-800">
                  <li>👈 بیزینس داری (خدمات، فروشگاه، رستوران، سالن، مشاوره…)</li>
                  <li>👈 پیج داری ولی پست و ریلز برات مشتری نمی‌آره</li>
                  <li>👈 می‌خوای سال ۲۰۲۷ رو با مشتری‌های بیشتر شروع کنی</li>
                </ul>
              </div>
              <div className="rounded-2xl bg-white p-4 shadow-sm">
                <p className="text-sm font-bold text-neutral-900">👋 علی لطفی</p>
                <p className="mt-1 text-sm leading-7 text-neutral-700">
                  فقط توی ۳ ماه گذشته به بیشتر از ۲۰۰ بیزینس ایرانی در آمریکا و کانادا کمک کردم با تبلیغات اینستاگرام مشتری جدید بسازن.
                </p>
              </div>
              <div className="rounded-2xl border-2 border-dashed border-amber-300 bg-amber-50 p-4">
                <p className="text-sm font-bold leading-7 text-neutral-900">
                  🎁 اتفاقاً برای اونایی که لایو رو حاضر می‌شن، یک هدیه فوق‌العاده داریم برای بیزینس‌تون
                </p>
                <p className="mt-1 text-xs font-semibold text-rose-600">🔒 این جلسه بازپخش ندارد — فقط حاضرین لایو هدیه می‌گیرند.</p>
              </div>
              <button
                type="button"
                onClick={() => setSignupOpen(true)}
                className="min-h-[52px] w-full rounded-xl bg-gradient-to-l from-rose-500 to-amber-500 text-base font-bold text-white shadow-md active:scale-[0.98]"
              >
                🎟️ همین الان صندلی رایگانت رو رزرو کن
              </button>
            </div>
          )}

          {!progressive && !blockedRegion && !waitlistMode && !needsRoundChoice && (
          <form
            ref={formRef}
            onSubmit={handleSubmit}
            dir={isPF ? "rtl" : "ltr"}
            className={`mt-2 space-y-4 scroll-mt-4 rounded-2xl border-2 border-rose-200 bg-white p-5 shadow-sm ${isPF ? "text-right" : "text-left"}`}
          >
            <div className="flex items-center justify-center gap-2 whitespace-nowrap">
              <h2 className="text-base font-semibold text-neutral-900">
                {isPF ? "🎁 ثبت‌نام رایگان 🎁" : "🎁 Free Registration 🎁"}
              </h2>
              <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2.5 py-1 text-[10px] font-bold text-rose-600">
                <span className="relative flex h-2 w-2">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-rose-400 opacity-75" />
                  <span className="relative inline-flex h-2 w-2 rounded-full bg-rose-500" />
                </span>
                {isPF ? "🔥 ظرفیت محدود" : "🔥 Free seats are limited"}
              </span>
            </div>


            <div>
              <label className="mb-1 flex items-baseline justify-between gap-2 text-sm font-medium text-neutral-800">
                {isPF ? (
                  <>
                    <span>نام و نام خانوادگی</span>
                    <span dir="ltr" className="text-xs font-semibold text-neutral-500">Full Name</span>
                  </>
                ) : (
                  "Full Name"
                )}
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                maxLength={100}
                className="min-h-[48px] w-full rounded-xl border border-neutral-300 bg-white px-4 text-base text-neutral-900 outline-none focus:border-rose-500"
                placeholder={isPF ? "مثلاً: سارا احمدی" : "e.g. Sara Ahmadi"}
                dir={isPF ? "auto" : "ltr"}
              />
              {errors.name && (
                <p className="mt-1 text-xs text-rose-600">{errors.name}</p>
              )}
            </div>

            <div>
              <label className="mb-1 flex items-baseline justify-between gap-2 text-sm font-medium text-neutral-800">
                {isPF ? (
                  <>
                    <span>ایمیل شما (برای ارسال لینک وبینار)</span>
                    <span dir="ltr" className="text-xs font-semibold text-neutral-500">Email</span>
                  </>
                ) : (
                  "Email"
                )}
              </label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                maxLength={255}
                className="min-h-[48px] w-full rounded-xl border border-neutral-300 bg-white px-4 text-base text-neutral-900 outline-none focus:border-rose-500"
                placeholder="you@example.com"
                dir="ltr"
              />
              {errors.email && (
                <p className="mt-1 text-xs text-rose-600">{errors.email}</p>
              )}
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="min-h-[52px] w-full rounded-xl bg-gradient-to-l from-rose-500 to-amber-500 text-base font-bold text-white shadow-md transition active:scale-[0.98] disabled:opacity-60"
            >
              {submitting ? (isPF ? "در حال ثبت‌نام..." : "Registering...") : (isPF ? "ثبت‌نام رایگان و رزرو صندلی" : "Register Free")}
            </button>

            <p className="text-center text-[11px] font-semibold leading-5 text-rose-600">
              {isPF ? "🔒 این جلسه بازپخش ندارد و ظرفیت لایو محدود است." : "🔒 Seats are limited. No recording will be shared."}
            </p>

            <p className="text-center text-[11px] leading-5 text-neutral-500">
              {isPF ? "لینک اختصاصی بلافاصله برایتان ایمیل می‌شود." : "By registering, the webinar link and reminders will be sent to your email."}
            </p>
          </form>
          )}

          {isPF && !blockedRegion && !waitlistMode && (
            <div className="mt-6 space-y-4 text-right">
              {videoBlock}
              <div className="rounded-2xl bg-white p-4 shadow-sm">
                <p className="mb-2 text-sm font-bold text-rose-600">در این وبینار ۹۰ دقیقه‌ای زنده:</p>
                <ul className="space-y-2 text-sm font-semibold leading-6 text-neutral-900">
                  <li>✅ نقشه راه رسیدن به قدرت ۱۰ برابری — هم در زبان خودت، هم در زبان کشور جدید</li>
                  <li>✅ چطور سریع‌تر در کشور جدید جا بیفتی و اعتبار و گذشته‌ات را دوباره بسازی</li>
                  <li>✅ ساختن ارتباطات سطح بالا که تو را چند پله رشد می‌دهد</li>
                  <li>✅ بازسازی اعتمادبه‌نفس و قدرت درونی که بعد از مهاجرت کم شده</li>
                  <li>🎁 تست یکی از فاکتورهای قدرت درونی در لایو + PDF تحلیل آن هدیه برای حاضرین</li>
                </ul>
              </div>
              <div className="rounded-2xl bg-white p-4 shadow-sm">
                <p className="mb-2 text-sm font-bold text-rose-600">این وبینار برای توست اگر…</p>
                <ul className="space-y-2 text-sm leading-6 text-neutral-800">
                  <li>💭 مهاجرت کرده‌ای — مهم نیست چند سال پیش</li>
                  <li>💭 حس می‌کنی قبلاً خیلی مطمئن‌تر و قدرتمندتر بودی و می‌پرسی «اون خانم کجا رفته؟»</li>
                  <li>💭 می‌خواهی کار، درآمد، ارتباطات و زندگی‌ات را اینجا از صفر و سریع‌تر بسازی</li>
                </ul>
              </div>
              <blockquote className="rounded-2xl bg-rose-50 p-4 text-sm font-bold leading-7 text-neutral-900">
                «مهاجرت یعنی همه چیز را پشت سر گذاشتن و با یک چمدان آمدن. آن خانم قدرتمند هنوز همان‌جاست؛ فقط لازم است یادآوری شود.»
              </blockquote>
              <div className="rounded-2xl bg-white p-4 shadow-sm">
                <p className="text-sm font-bold text-neutral-900">👩‍💼 راضیه میرزایی</p>
                <p className="mt-1 text-sm leading-6 text-neutral-800">
                  مربی کسب‌وکارهای خانمانه؛ در ۱۰ سال گذشته به صدها هزار خانم در سراسر دنیا کمک کرده اعتمادبه‌نفس و قدرت درونی‌شان را بازسازی کنند و در همه جنبه‌های زندگی چند پله رشد کنند.
                </p>
              </div>
              <button
                type="button"
                onClick={() => formRef.current?.scrollIntoView({ behavior: "smooth" })}
                className="min-h-[52px] w-full rounded-xl bg-gradient-to-l from-rose-500 to-amber-500 text-base font-bold text-white shadow-md active:scale-[0.98]"
              >
                همین الان صندلی‌ات را رزرو کن ↑
              </button>
            </div>
          )}
        </main>
      </div>
    </>
  );
}
