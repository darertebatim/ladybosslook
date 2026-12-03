import { Calendar } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Shared "upcoming round" details box.
 * Mirrors the first-session box on the acquisition landing pages:
 * a card with a bold title row, then a peach row holding white pills.
 *
 * The "Time" pill is always the official Los Angeles (Pacific) time, since
 * sessions are scheduled in PT. "Your local time" converts that instant to
 * the visitor's own timezone.
 *
 * tone="light" forces the light-mode palette so the card can sit on
 * pages that are always light (e.g. the payment success page).
 */
type RoundDetailsCardProps = {
  roundName?: string | null;
  dateLabel?: string | null;
  durationMin?: number | string | null;
  hasMeet?: boolean;
  /** Real session start; drives the PT "Time" pill and the local-time pill. */
  startDate?: Date | null;
  className?: string;
  tone?: "theme" | "light";
};

/** Light-mode token values, applied to this subtree only. */
const LIGHT_TOKENS = {
  "--card": "0 0% 100%",
  "--secondary": "28 95% 92%",
  "--primary": "10 80% 55%",
  "--foreground": "230 15% 15%",
} as React.CSSProperties;

/** Format a session instant in Los Angeles (Pacific) time, e.g. "5:00 PM PDT". */
function formatPacific(date: Date): string | null {
  try {
    const time = new Intl.DateTimeFormat("en-US", {
      timeZone: "America/Los_Angeles",
      hour: "numeric",
      minute: "2-digit",
      hour12: true,
    }).format(date);
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone: "America/Los_Angeles",
      timeZoneName: "short",
    }).formatToParts(date);
    const zone = parts.find((p) => p.type === "timeZoneName")?.value || "";
    return zone ? `${time} ${zone}` : time;
  } catch {
    return null;
  }
}

function Pill({ icon, label, value }: { icon: string; label?: string; value: string }) {
  return (
    <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-card px-2.5 py-1 text-foreground">
      <span aria-hidden>{icon}</span>
      {label && <span>{label}</span>}
      <span className="text-primary">{value}</span>
    </span>
  );
}

export function RoundDetailsCard({
  roundName,
  dateLabel,
  durationMin,
  hasMeet,
  startDate,
  className,
  tone = "theme",
}: RoundDetailsCardProps) {
  const duration =
    durationMin !== null && durationMin !== undefined && `${durationMin}`.trim() !== ""
      ? `${durationMin} min`
      : null;

  const hasStart = !!startDate && !isNaN(startDate.getTime());
  const timeLabel = hasStart ? formatPacific(startDate as Date) : null;

  let localLabel: string | null = null;
  if (hasStart) {
    try {
      const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
      const city = tz?.split("/").pop()?.replace(/_/g, " ");
      const t = new Intl.DateTimeFormat("en-US", {
        weekday: "short", hour: "numeric", minute: "2-digit", timeZoneName: "short",
      }).format(startDate as Date);
      localLabel = city ? `${t} (${city})` : t;
    } catch { localLabel = null; }
  }

  return (
    <div
      style={tone === "light" ? LIGHT_TOKENS : undefined}
      className={cn("rounded-3xl bg-card p-4 shadow-ios", className)}
    >
      <p className="flex items-center gap-1.5 text-[15px] font-extrabold text-foreground">
        <Calendar className="h-5 w-5 shrink-0 text-primary" />
        <span>
          <span className="text-muted-foreground font-bold">Your Cohort: </span>
          {roundName || "Upcoming Round"}
        </span>
      </p>
      <div className="mt-3 rounded-2xl bg-secondary px-3 py-2.5">
        <div className="flex flex-col items-start gap-1.5 text-xs font-bold">
          {dateLabel && <Pill icon="📅" label="Starts:" value={dateLabel} />}
          {timeLabel && <Pill icon="🕒" label="Time:" value={timeLabel} />}
          {localLabel && <Pill icon="📍" label="Your local time:" value={localLabel} />}
          {(duration || hasMeet) && (
            <div className="flex flex-wrap gap-1.5">
              {duration && <Pill icon="⏱️" label="Duration:" value={duration} />}
              {hasMeet && <Pill icon="🎥" value="Google Meet" />}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
