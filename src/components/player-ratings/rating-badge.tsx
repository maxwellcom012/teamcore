// Rating badge — the visual form of the canonical match rating from
// @/lib/player-ratings. Presentation only: it never computes anything.

import { cn } from "@/lib/utils";
import type { PlayerMatchRating } from "@/lib/player-ratings";

const BAND_CLASS: Record<PlayerMatchRating["band"], string> = {
  below_average: "bg-muted text-muted-foreground border-border",
  average: "bg-secondary text-secondary-foreground border-border",
  good: "bg-primary/10 text-primary border-primary/30",
  excellent: "bg-accent/15 text-accent border-accent/40",
  outstanding: "bg-accent text-accent-foreground border-accent",
};

export function RatingBadge({
  rating,
  size = "md",
  className,
}: {
  rating: PlayerMatchRating;
  size?: "sm" | "md";
  className?: string;
}) {
  return (
    <span
      title={`Match rating ${rating.rating.toFixed(1)}${
        rating.lowMinutes
          ? " — short cameo, indicative only"
          : rating.minutesAssumed
            ? " — minutes unknown, full match assumed"
            : ""
      }`}
      className={cn(
        "inline-flex shrink-0 items-center justify-center rounded-lg border font-bold tabular-nums",
        size === "sm" ? "h-6 min-w-8 px-1.5 text-[11px]" : "h-8 min-w-11 px-2 text-sm",
        BAND_CLASS[rating.band],
        className,
      )}
    >
      {rating.rating.toFixed(1)}
    </span>
  );
}
