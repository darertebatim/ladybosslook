import { Calendar } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Shared "upcoming round" details box.
 * Mirrors the first-session box on the acquisition landing pages:
 * a card with a bold title row, then a peach row holding white pills.
 *
 * tone="light" forces the light-mode palette so the card can sit on
 * pages that are always light (e.g. the payment success page).
 */
type RoundDetailsCardProps = {
  roundName?: string | null;
  dateLabel?: string | null;
  timeLabel?: string | null;
  durationMin?: number | string | null;
  hasMeet?: boolean;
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
  timeLabel,
  durationMin,
  hasMeet,
  className,
  tone = "theme",
}: RoundDetailsCardProps) {
  const duration =
    durationMin !== null && durationMin !== undefined && `${durationMin}`.trim() !== ""
      ? `${durationMin} min`
      : null;

  return (
    <div
      style={tone === "light" ? LIGHT_TOKENS : undefined}
      className={cn("rounded-3xl bg-card p-4 shadow-ios", className)}
    >
      <p className="flex items-center gap-1.5 text-[15px] font-extrabold text-foreground">
        <Calendar className="h-5 w-5 shrink-0 text-primary" />
        {roundName || "Upcoming Round"}
      </p>
      <div className="mt-3 rounded-2xl bg-secondary px-3 py-2.5">
        <div className="flex flex-wrap gap-1.5 text-xs font-bold">
          {dateLabel && <Pill icon="📅" label="Starts:" value={dateLabel} />}
          {timeLabel && <Pill icon="🕒" label="Time:" value={timeLabel} />}
          {duration && <Pill icon="⏱️" label="Duration:" value={duration} />}
          {hasMeet && <Pill icon="🎥" value="Google Meet" />}
        </div>
      </div>
    </div>
  );
}
