// Filter bar for the Player Analysis page.
// Stateless presentation: the parent owns the AnalysisFilters value.

import { useMemo, useState } from "react";
import { Check, ChevronsUpDown, Filter, X } from "lucide-react";

import type { AnalysisFilters, AnalysisMatch } from "@/lib/player-analysis";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

const COMPETITION_LABEL: Record<string, string> = {
  league: "League",
  cup: "Cup",
  friendly: "Friendly",
  tournament: "Tournament",
  training_match: "Training Match",
};

function matchLabel(m: AnalysisMatch): string {
  const d = m.kickoff_at.slice(0, 10);
  return `${d} vs ${m.opponent_name ?? "Opponent"}`;
}

export interface AnalysisFilterBarProps {
  filters: AnalysisFilters;
  onChange: (f: AnalysisFilters) => void;
  matches: AnalysisMatch[];
  seasons: Array<{ id: string; name: string }>;
}

export function AnalysisFilterBar({
  filters,
  onChange,
  matches,
  seasons,
}: AnalysisFilterBarProps) {
  const [matchOpen, setMatchOpen] = useState(false);
  const [showMore, setShowMore] = useState(false);

  const competitionTypes = useMemo(
    () => [...new Set(matches.map((m) => m.competition_type))].sort(),
    [matches],
  );

  // Only offer venues that actually exist in the loaded matches — picking an
  // empty venue (e.g. neutral with no neutral games) looked like a bug.
  const venueCounts = useMemo(() => {
    const c: Record<string, number> = { home: 0, away: 0, neutral: 0 };
    for (const m of matches) if (m.venue_type && m.venue_type in c) c[m.venue_type]! += 1;
    return c;
  }, [matches]);

  const set = (patch: Partial<AnalysisFilters>) => onChange({ ...filters, ...patch });

  const activeCount =
    (filters.season_id ? 1 : 0) +
    (filters.competition_type ? 1 : 0) +
    (filters.venue_type ? 1 : 0) +
    (filters.official_only ? 1 : 0) +
    (filters.match_ids && filters.match_ids.length > 0 ? 1 : 0) +
    (filters.date_from ? 1 : 0) +
    (filters.date_to ? 1 : 0);

  const matchCount = filters.match_ids?.length ?? 0;

  return (
    <div className="flex flex-col gap-3">
      <div className="grid grid-cols-2 items-center gap-2 sm:flex sm:flex-wrap">
        <Badge variant="secondary" className="w-fit gap-1">
          <Filter className="h-3 w-3" />
          Filters
          {activeCount > 0 && <span className="text-xs">({activeCount})</span>}
        </Badge>

        {/* Season */}
        <Select
          value={filters.season_id ?? "all"}
          onValueChange={(v) => set({ season_id: v === "all" ? undefined : v })}
        >
          <SelectTrigger className="h-8 w-full text-xs sm:w-[150px]">
            <SelectValue placeholder="Season" />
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

        {/* Matches (multi) */}
        <Popover open={matchOpen} onOpenChange={setMatchOpen}>
          <PopoverTrigger asChild>
            <Button variant="outline" className="h-8 w-full justify-between text-xs sm:w-[220px]">
              <span className="truncate">
                {matchCount === 0 ? "All matches" : `${matchCount} selected`}
              </span>
              <ChevronsUpDown className="ml-2 h-3.5 w-3.5 shrink-0 opacity-50" />
            </Button>
          </PopoverTrigger>
          <PopoverContent className="w-[280px] p-0" align="start">
            <Command>
              <CommandInput placeholder="Search matches..." />
              <CommandList>
                <CommandEmpty>No matches found.</CommandEmpty>
                <CommandGroup>
                  <CommandItem
                    value="__all__"
                    onSelect={() => set({ match_ids: undefined })}
                  >
                    <Check
                      className={cn(
                        "mr-2 h-4 w-4",
                        matchCount === 0 ? "opacity-100" : "opacity-0",
                      )}
                    />
                    All matches
                  </CommandItem>
                </CommandGroup>
                <CommandGroup heading="Matches">
                  {[...matches].reverse().map((m) => {
                    const active = filters.match_ids?.includes(m.id) ?? false;
                    return (
                      <CommandItem
                        key={m.id}
                        value={matchLabel(m)}
                        onSelect={() => {
                          const cur = filters.match_ids ?? [];
                          set({
                            match_ids: active
                              ? cur.filter((id) => id !== m.id)
                              : [...cur, m.id],
                          });
                        }}
                      >
                        <Check
                          className={cn("mr-2 h-4 w-4", active ? "opacity-100" : "opacity-0")}
                        />
                        <span className="truncate">{matchLabel(m)}</span>
                      </CommandItem>
                    );
                  })}
                </CommandGroup>
              </CommandList>
            </Command>
          </PopoverContent>
        </Popover>

        {/* Venue */}
        <Select
          value={filters.venue_type ?? "all"}
          onValueChange={(v) =>
            set({ venue_type: v === "all" ? undefined : (v as AnalysisFilters["venue_type"]) })
          }
        >
          <SelectTrigger className="h-8 w-full text-xs sm:w-[120px]">
            <SelectValue placeholder="Venue" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All venues</SelectItem>
            {(["home", "away", "neutral"] as const).map((v) => (
              <SelectItem key={v} value={v} disabled={venueCounts[v] === 0}>
                {v === "home" ? "Home" : v === "away" ? "Away" : "Neutral"}
                <span className="ml-1 text-muted-foreground">({venueCounts[v] ?? 0})</span>
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Button
          variant="ghost"
          size="sm"
          className="h-8 text-xs"
          onClick={() => setShowMore((v) => !v)}
        >
          {showMore ? "Less" : "More"}
        </Button>

        {activeCount > 0 && (
          <Button
            variant="ghost"
            size="sm"
            className="h-8 gap-1 text-xs text-muted-foreground"
            onClick={() => onChange({})}
          >
            <X className="h-3 w-3" />
            Clear
          </Button>
        )}
      </div>

      {showMore && (
        <div className="grid grid-cols-2 items-center gap-2 rounded-md border bg-muted/30 p-2 sm:flex sm:flex-wrap">
          {/* Competition */}
          <Select
            value={filters.competition_type ?? "all"}
            onValueChange={(v) => set({ competition_type: v === "all" ? undefined : v })}
          >
            <SelectTrigger className="h-8 w-full text-xs sm:w-[150px]">
              <SelectValue placeholder="Competition" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All competitions</SelectItem>
              {competitionTypes.map((c) => (
                <SelectItem key={c} value={c}>
                  {COMPETITION_LABEL[c] ?? c}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          {/* Official only */}
          <Select
            value={filters.official_only ? "official" : "all"}
            onValueChange={(v) => set({ official_only: v === "official" ? true : undefined })}
          >
            <SelectTrigger className="h-8 w-full text-xs sm:w-[140px]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All matches</SelectItem>
              <SelectItem value="official">Official only</SelectItem>
            </SelectContent>
          </Select>

          {/* Date range */}
          <div className="col-span-2 grid grid-cols-2 gap-2 text-xs text-muted-foreground sm:flex sm:items-center">
            <label className="grid gap-1"><span>From</span>
            <Input
              type="date"
              className="h-8 w-full text-xs sm:w-[130px]"
              value={filters.date_from ?? ""}
              onChange={(e) => set({ date_from: e.target.value || undefined })}
            /></label>
            <label className="grid gap-1"><span>To</span>
            <Input
              type="date"
              className="h-8 w-full text-xs sm:w-[130px]"
              value={filters.date_to ?? ""}
              onChange={(e) => set({ date_to: e.target.value || undefined })}
            /></label>
          </div>
        </div>
      )}
    </div>
  );
}
