// Match header for the Visualization Center. Pure presentation — it renders
// whatever match summary the route already loaded.

import { CalendarDays, MapPin, Trophy } from "lucide-react";
import { Badge } from "@/components/ui/badge";

export interface VizMatchInfo {
  opponent?: string | null;
  competition?: string | null;
  matchDate?: string | null;
  venue?: string | null;
  homeAway?: string | null;
  goalsFor?: number | null;
  goalsAgainst?: number | null;
  status?: string | null;
}

function formatDate(value?: string | null): string | null {
  if (!value) return null;
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return null;
  return d.toLocaleDateString(undefined, { day: "2-digit", month: "short", year: "numeric" });
}

export function VizMatchHeader({
  match,
  eventCount,
}: {
  match?: VizMatchInfo;
  eventCount: number;
}) {
  const date = formatDate(match?.matchDate);
  const hasScore = match?.goalsFor != null && match?.goalsAgainst != null;

  return (
    <header className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-4 rounded-xl border bg-card p-4 shadow-sm sm:flex sm:flex-wrap sm:justify-between">
      <div className="flex min-w-0 items-center gap-3">
        <div className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary">
          <Trophy className="h-5 w-5" />
        </div>
        <div className="min-w-0">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
            Visualization Center
          </p>
          <h1 className="truncate text-lg font-bold leading-tight sm:text-xl">
            {match?.opponent ? `SHABANA FC vs ${match.opponent}` : "Match Visualization"}
          </h1>
          <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-muted-foreground">
            {match?.competition && <span className="truncate">{match.competition}</span>}
            {date && (
              <span className="flex items-center gap-1">
                <CalendarDays className="h-3 w-3" /> {date}
              </span>
            )}
            {match?.venue && (
              <span className="flex items-center gap-1 truncate">
                <MapPin className="h-3 w-3" /> {match.venue}
              </span>
            )}
          </div>
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-2">
        {hasScore && (
          <div className="rounded-lg border bg-muted/40 px-3 py-1.5 text-center">
            <p className="text-[10px] uppercase tracking-wider text-muted-foreground">Score</p>
            <p className="text-base font-bold tabular-nums leading-tight">
              {match?.goalsFor} – {match?.goalsAgainst}
            </p>
          </div>
        )}
        {match?.homeAway && (
          <Badge variant="outline" className="capitalize">
            {match.homeAway}
          </Badge>
        )}
        <Badge variant="secondary" className="tabular-nums">
          {eventCount} events
        </Badge>
      </div>
    </header>
  );
}
