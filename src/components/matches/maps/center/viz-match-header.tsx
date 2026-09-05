// Match header for the Visualization Center: fixtures, score, competition,
// date, venue and the single match-period selector (Full Match / 1st / 2nd).
// Pure presentation — it renders whatever match summary the route loaded and
// reports period changes upward.

import { CalendarDays, MapPin, Trophy } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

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

export type VizPeriodKey = "all" | "first_half" | "second_half";

const PERIOD_OPTIONS: ReadonlyArray<{ key: VizPeriodKey; label: string; short: string }> = [
  { key: "all", label: "Full Match", short: "Full" },
  { key: "first_half", label: "1st Half", short: "1st" },
  { key: "second_half", label: "2nd Half", short: "2nd" },
];

function formatDate(value?: string | null): string | null {
  if (!value) return null;
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return null;
  return d.toLocaleDateString(undefined, { day: "2-digit", month: "short", year: "numeric" });
}

export function VizMatchHeader({
  match,
  eventCount,
  period,
  onPeriodChange,
}: {
  match?: VizMatchInfo;
  eventCount: number;
  period: VizPeriodKey;
  onPeriodChange: (next: VizPeriodKey) => void;
}) {
  const date = formatDate(match?.matchDate);
  const hasScore = match?.goalsFor != null && match?.goalsAgainst != null;
  const away = (match?.homeAway ?? "").toLowerCase() === "away";
  const home = away ? (match?.opponent ?? "Opponent") : "SHABANA FC";
  const guest = away ? "SHABANA FC" : (match?.opponent ?? "Opponent");
  const homeGoals = away ? match?.goalsAgainst : match?.goalsFor;
  const guestGoals = away ? match?.goalsFor : match?.goalsAgainst;

  return (
    <header className="flex flex-col gap-3 rounded-2xl border bg-card p-4 shadow-sm">
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-4">
        <div className="flex min-w-0 items-center gap-3">
          <div className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary">
            <Trophy className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <h1 className="truncate text-lg font-bold leading-tight sm:text-xl">
              {home} <span className="text-muted-foreground">vs</span> {guest}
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
              {match?.homeAway && <span className="capitalize">{match.homeAway}</span>}
            </div>
          </div>
        </div>

        {hasScore && (
          <div className="shrink-0 rounded-xl border bg-muted/40 px-3 py-1.5 text-center">
            <p className="text-[10px] uppercase tracking-wider text-muted-foreground">Score</p>
            <p className="text-lg font-bold tabular-nums leading-tight">
              {homeGoals} – {guestGoals}
            </p>
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-3">
        <div
          role="group"
          aria-label="Match period"
          className="flex overflow-hidden rounded-lg border"
        >
          {PERIOD_OPTIONS.map((o) => {
            const on = o.key === period;
            return (
              <button
                key={o.key}
                type="button"
                onClick={() => onPeriodChange(o.key)}
                aria-pressed={on}
                className={cn(
                  "h-8 px-3 text-xs font-semibold transition-colors",
                  on
                    ? "bg-primary text-primary-foreground"
                    : "bg-card text-muted-foreground hover:bg-muted hover:text-foreground",
                )}
              >
                <span className="hidden sm:inline">{o.label}</span>
                <span className="sm:hidden">{o.short}</span>
              </button>
            );
          })}
        </div>
        <Badge variant="secondary" className="tabular-nums">
          {eventCount} events in scope
        </Badge>
      </div>
    </header>
  );
}
