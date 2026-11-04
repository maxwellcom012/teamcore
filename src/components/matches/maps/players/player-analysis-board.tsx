// Players board — the per-player match analysis view of the Visualization
// Center. Left: every player with tagged actions. Right: his numbers, the
// same radar used in Player Compare (scoped to this match) and a mini pitch
// of his own actions. No engine work happens here.

import { useEffect, useMemo, useState } from "react";
import { Users, Shirt } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { cn } from "@/lib/utils";
import { RadarView } from "@/components/radar";
import { pickTemplateForPositions } from "@/lib/radar";
import { positionGroup } from "@/lib/player-comparison";
import {
  eventsOfPlayer,
  playerMatchRadarInput,
  summarizeMatchPlayers,
} from "@/lib/match-player-stats";
import { matchRating } from "@/lib/player-ratings";
import { RatingBadge } from "@/components/player-ratings/rating-badge";
import type { OverlayEvent } from "@/components/matches/tagging/event-selection";
import type { RosterPlayer } from "@/components/matches/squad-picker";
import { PlayerStatTables } from "./player-stat-tables";
import {
  PLAYER_MINI_MAP_IDS,
  PlayerMiniMap,
  playerMiniMapDef,
} from "./player-mini-map";

export interface PlayerAnalysisBoardProps {
  /** Direction-normalized events already narrowed by the workspace filters. */
  events: OverlayEvent[];
  roster: RosterPlayer[];
  /** player_id → minutes played, from match participation. */
  minutes?: ReadonlyMap<string, number | null>;
}

export function PlayerAnalysisBoard({
  events,
  roster,
  minutes,
}: PlayerAnalysisBoardProps) {
  const players = useMemo(
    () => summarizeMatchPlayers(events, roster, minutes),
    [events, roster, minutes],
  );
  // Canonical match ratings — same counts the tables show, one source.
  const ratings = useMemo(
    () =>
      new Map(
        players.map((p) => [p.playerId, matchRating(p.counts, p.minutes, p.position)]),
      ),
    [players],
  );
  const rosterMap = useMemo(() => new Map(roster.map((r) => [r.id, r])), [roster]);

  const [selectedId, setSelectedId] = useState<string | null>(null);
  useEffect(() => {
    if (players.length === 0) {
      setSelectedId(null);
      return;
    }
    if (!selectedId || !players.some((p) => p.playerId === selectedId)) {
      setSelectedId(players[0]!.playerId);
    }
  }, [players, selectedId]);

  const [mapId, setMapId] = useState<string>(PLAYER_MINI_MAP_IDS[0]);
  const miniDef = playerMiniMapDef(mapId) ?? playerMiniMapDef(PLAYER_MINI_MAP_IDS[0]);

  const selected = players.find((p) => p.playerId === selectedId) ?? null;
  const playerEvents = useMemo(
    () => (selected ? eventsOfPlayer(events, selected.playerId) : []),
    [events, selected],
  );
  const radarInput = useMemo(
    () => (selected ? playerMatchRadarInput(selected, players) : null),
    [selected, players],
  );

  if (players.length === 0) {
    return (
      <div className="rounded-2xl border bg-card p-8 text-center text-sm text-muted-foreground">
        No player actions in the current filter. Widen the time scope or clear the
        filters to see per-player analysis.
      </div>
    );
  }

  return (
    <div className="grid min-w-0 grid-cols-1 gap-4 xl:grid-cols-[minmax(0,300px)_minmax(0,1fr)]">
      {/* Squad list */}
      <div className="flex min-w-0 flex-col rounded-2xl border bg-card p-3 shadow-sm">
        <div className="mb-2 flex items-center gap-2 px-1">
          <Users className="h-4 w-4 text-muted-foreground" />
          <h3 className="text-sm font-semibold">Players in view</h3>
          <Badge variant="secondary" className="ml-auto tabular-nums">
            {players.length}
          </Badge>
        </div>
        <ScrollArea className="max-h-[520px] pr-2">
          <div className="flex flex-col gap-1">
            {players.map((p) => {
              const active = p.playerId === selectedId;
              return (
                <button
                  key={p.playerId}
                  type="button"
                  onClick={() => setSelectedId(p.playerId)}
                  className={cn(
                    "flex items-center gap-2.5 rounded-xl px-2.5 py-2 text-left transition-colors",
                    active ? "bg-primary/10 ring-1 ring-primary/40" : "hover:bg-muted/60",
                  )}
                >
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-muted text-xs font-semibold tabular-nums">
                    {p.jerseyNumber ?? "—"}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">{p.name}</span>
                    <span className="block truncate text-[11px] text-muted-foreground">
                      {[p.position ?? "—", p.minutes != null ? `${p.minutes}'` : null]
                        .filter(Boolean)
                        .join(" · ")}
                    </span>
                  </span>
                  {ratings.get(p.playerId) && (
                    <RatingBadge rating={ratings.get(p.playerId)!} size="sm" />
                  )}
                  <span className="shrink-0 text-xs font-semibold tabular-nums text-muted-foreground">
                    {p.eventCount}
                  </span>
                </button>
              );
            })}
          </div>
        </ScrollArea>
      </div>

      {/* Detail */}
      {selected && (
        <div className="flex min-w-0 flex-col gap-4">
          <div className="flex flex-wrap items-center gap-3 rounded-2xl border bg-card p-4 shadow-sm">
            <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary/10 text-base font-bold tabular-nums text-primary">
              {selected.jerseyNumber ?? "—"}
            </span>
            <div className="min-w-0 flex-1">
              <h2 className="truncate text-base font-semibold leading-tight">
                {selected.name}
              </h2>
              <p className="text-xs text-muted-foreground">
                {[
                  selected.position ?? "Position n/a",
                  selected.minutes != null ? `${selected.minutes} minutes played` : null,
                  `${selected.eventCount} actions in view`,
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
            </div>
            {ratings.get(selected.playerId) && (
              <span className="flex items-center gap-1.5">
                <RatingBadge rating={ratings.get(selected.playerId)!} />
                <span className="text-[11px] text-muted-foreground">
                  {ratings.get(selected.playerId)!.lowMinutes
                    ? "short cameo — indicative"
                    : ratings.get(selected.playerId)!.minutesAssumed
                      ? "minutes unknown"
                      : "match rating"}
                </span>
              </span>
            )}
            <Badge variant="outline" className="gap-1">
              <Shirt className="h-3 w-3" /> Match scope
            </Badge>
          </div>

          <PlayerStatTables counts={selected.counts} />

          {radarInput && (
            <RadarView
              input={radarInput}
              title="Match Radar"
              categoryLabels={{ creation: "Passing & Creation" }}
              autoTemplate={pickTemplateForPositions([positionGroup(selected.position)])}
            />
          )}

          {miniDef && (
            <div className="flex min-w-0 flex-col gap-3 rounded-2xl border bg-card p-4 shadow-sm">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-sm font-semibold">{selected.name} · action map</h3>
                <div className="ml-auto flex flex-wrap gap-1.5">
                  {PLAYER_MINI_MAP_IDS.map((id) => {
                    const def = playerMiniMapDef(id);
                    if (!def) return null;
                    return (
                      <Button
                        key={id}
                        size="sm"
                        variant={id === mapId ? "default" : "outline"}
                        onClick={() => setMapId(id)}
                      >
                        {def.title}
                      </Button>
                    );
                  })}
                </div>
              </div>
              <PlayerMiniMap def={miniDef} events={playerEvents} roster={rosterMap} />
            </div>
          )}
        </div>
      )}
    </div>
  );
}
