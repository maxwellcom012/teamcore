// Reusable filter bar for team statistics. Stateless: emits a
// TeamStatisticFilters payload upward. Encodes competition + venue
// shorthands into single dropdowns so users don't have to reason
// about the underlying filter fields.

import type { TeamStatisticFilters } from "@/lib/team-statistics";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Button } from "@/components/ui/button";

export interface TeamFilterSeasonOption {
  id: string;
  name: string;
}

export interface TeamStatisticsFilterBarProps {
  seasons: TeamFilterSeasonOption[];
  value: TeamStatisticFilters;
  onChange: (next: TeamStatisticFilters) => void;
}

type ScopeKey =
  | "all"
  | "official"
  | "league"
  | "cup"
  | "tournament"
  | "friendly"
  | "training_match";

type VenueKey = "all" | "home" | "away";

function readScope(f: TeamStatisticFilters): ScopeKey {
  if (f.official_only) return "official";
  if (f.league_only) return "league";
  if (f.cup_only) return "cup";
  if (f.friendly_only) return "friendly";
  const c = f.competition_type;
  if (typeof c === "string") {
    if (
      c === "league" ||
      c === "cup" ||
      c === "tournament" ||
      c === "friendly" ||
      c === "training_match"
    ) {
      return c;
    }
  }
  return "all";
}

function writeScope(f: TeamStatisticFilters, scope: ScopeKey): TeamStatisticFilters {
  const next: TeamStatisticFilters = { ...f };
  delete next.official_only;
  delete next.league_only;
  delete next.cup_only;
  delete next.friendly_only;
  delete next.competition_type;
  if (scope === "all") return next;
  if (scope === "official") {
    next.official_only = true;
    return next;
  }
  if (scope === "league") {
    next.league_only = true;
    return next;
  }
  if (scope === "cup") {
    next.cup_only = true;
    return next;
  }
  if (scope === "friendly") {
    next.friendly_only = true;
    return next;
  }
  next.competition_type = scope;
  return next;
}

function readVenue(f: TeamStatisticFilters): VenueKey {
  if (f.home_only) return "home";
  if (f.away_only) return "away";
  const v = f.venue_type;
  if (v === "home" || v === "away") return v;
  return "all";
}

function writeVenue(f: TeamStatisticFilters, venue: VenueKey): TeamStatisticFilters {
  const next: TeamStatisticFilters = { ...f };
  delete next.home_only;
  delete next.away_only;
  delete next.venue_type;
  if (venue === "home") next.home_only = true;
  else if (venue === "away") next.away_only = true;
  return next;
}

export function TeamStatisticsFilterBar({
  seasons,
  value,
  onChange,
}: TeamStatisticsFilterBarProps) {
  const seasonValue = typeof value.season_id === "string" ? value.season_id : "all";
  const scope = readScope(value);
  const venue = readVenue(value);

  return (
    <div className="flex flex-wrap items-end gap-3 rounded-md border border-border/60 bg-muted/30 p-3">
      <div className="flex flex-col gap-1">
        <label className="text-xs uppercase tracking-wider text-muted-foreground">Season</label>
        <Select
          value={seasonValue}
          onValueChange={(v) => {
            const next: TeamStatisticFilters = { ...value };
            if (v === "all") delete next.season_id;
            else next.season_id = v;
            onChange(next);
          }}
        >
          <SelectTrigger className="w-[180px]">
            <SelectValue placeholder="All seasons" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All seasons</SelectItem>
            {seasons.map((s) => (
              <SelectItem key={s.id} value={s.id}>
                {s.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="flex flex-col gap-1">
        <label className="text-xs uppercase tracking-wider text-muted-foreground">
          Competition
        </label>
        <Select value={scope} onValueChange={(v) => onChange(writeScope(value, v as ScopeKey))}>
          <SelectTrigger className="w-[180px]">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All matches</SelectItem>
            <SelectItem value="official">Official only</SelectItem>
            <SelectItem value="league">League</SelectItem>
            <SelectItem value="cup">Cup</SelectItem>
            <SelectItem value="tournament">Tournament</SelectItem>
            <SelectItem value="friendly">Friendly</SelectItem>
            <SelectItem value="training_match">Training match</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <div className="flex flex-col gap-1">
        <label className="text-xs uppercase tracking-wider text-muted-foreground">Venue</label>
        <Select value={venue} onValueChange={(v) => onChange(writeVenue(value, v as VenueKey))}>
          <SelectTrigger className="w-[140px]">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Home & away</SelectItem>
            <SelectItem value="home">Home</SelectItem>
            <SelectItem value="away">Away</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <div className="flex flex-col gap-1">
        <label className="text-xs uppercase tracking-wider text-muted-foreground">From</label>
        <input
          type="date"
          value={typeof value.date_from === "string" ? value.date_from.slice(0, 10) : ""}
          onChange={(e) => {
            const next: TeamStatisticFilters = { ...value };
            if (e.target.value) next.date_from = e.target.value;
            else delete next.date_from;
            onChange(next);
          }}
          className="h-9 rounded-md border border-input bg-background px-3 text-sm"
        />
      </div>

      <div className="flex flex-col gap-1">
        <label className="text-xs uppercase tracking-wider text-muted-foreground">To</label>
        <input
          type="date"
          value={typeof value.date_to === "string" ? value.date_to.slice(0, 10) : ""}
          onChange={(e) => {
            const next: TeamStatisticFilters = { ...value };
            if (e.target.value) next.date_to = e.target.value;
            else delete next.date_to;
            onChange(next);
          }}
          className="h-9 rounded-md border border-input bg-background px-3 text-sm"
        />
      </div>

      <Button
        variant="ghost"
        size="sm"
        onClick={() => onChange({})}
        disabled={Object.keys(value).length === 0}
      >
        Reset
      </Button>
    </div>
  );
}
