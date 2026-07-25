// Stateless filter bar for the Match Statistics Center. Emits an updated
// CommonStatisticsFilters payload upward.

import type { CommonStatisticsFilters, StatisticsScope, StatisticsVenue } from "./filters";
import { DEFAULT_FILTERS } from "./filters";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";

export interface StatisticsFilterSeasonOption {
  id: string;
  name: string;
}

export interface StatisticsFiltersProps {
  seasons: StatisticsFilterSeasonOption[];
  value: CommonStatisticsFilters;
  onChange: (next: CommonStatisticsFilters) => void;
}

export function StatisticsFilters({ seasons, value, onChange }: StatisticsFiltersProps) {
  const seasonValue = value.season_id ?? "all";

  return (
    <div className="flex flex-wrap items-end gap-3 rounded-md border border-border/60 bg-muted/30 p-3">
      <div className="flex flex-col gap-1">
        <label className="text-xs uppercase tracking-wider text-muted-foreground">Season</label>
        <Select
          value={seasonValue}
          onValueChange={(v) =>
            onChange({ ...value, season_id: v === "all" ? undefined : v })
          }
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
        <Select
          value={value.scope}
          onValueChange={(v) => onChange({ ...value, scope: v as StatisticsScope })}
        >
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
        <Select
          value={value.venue}
          onValueChange={(v) => onChange({ ...value, venue: v as StatisticsVenue })}
        >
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
        <Input
          type="date"
          value={value.date_from ?? ""}
          onChange={(e) =>
            onChange({ ...value, date_from: e.target.value || undefined })
          }
          className="w-[160px]"
        />
      </div>

      <div className="flex flex-col gap-1">
        <label className="text-xs uppercase tracking-wider text-muted-foreground">To</label>
        <Input
          type="date"
          value={value.date_to ?? ""}
          onChange={(e) =>
            onChange({ ...value, date_to: e.target.value || undefined })
          }
          className="w-[160px]"
        />
      </div>

      <Button
        variant="ghost"
        size="sm"
        onClick={() => onChange({ ...DEFAULT_FILTERS })}
        disabled={
          value.season_id == null &&
          value.scope === "all" &&
          value.venue === "all" &&
          !value.date_from &&
          !value.date_to
        }
      >
        Reset
      </Button>
    </div>
  );
}
