// My Match Maps — a player's personal visualization of THEIR OWN tagged
// events, one match at a time. Reuses the Visualization Center map engine
// (registry, stage, interactive legend) with a lightweight local filter state
// instead of the staff workspace store. Data comes from my-maps.functions,
// which is self-scoped to the signed-in player.

import { useCallback, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { TooltipProvider } from "@/components/ui/tooltip";
import { LoadingRows } from "@/components/common/loading-state";
import { ErrorState } from "@/components/common/error-state";
import { MapProvider } from "@/components/matches/maps/map-engine/map-provider";
import { MapViewportProvider } from "@/components/matches/maps/map-engine/map-viewport";
import { getMap, listMaps } from "@/components/matches/maps/map-engine/map-registry";
import { groupMaps, sortMaps } from "@/components/matches/maps/center/viz-catalogue";
import { VizStageCard } from "@/components/matches/maps/center/viz-stage-card";
import { orientEvents } from "@/components/matches/maps/map-engine/orient-events";
import { selectMapEvents } from "@/components/matches/maps/map-engine/select-map-events";
import {
  getMyMatchMapData,
  listMyMapMatches,
  type MyMapMatchListItem,
} from "@/lib/my-maps.functions";
import type { OverlayEvent } from "@/components/matches/tagging/event-selection";
import type { RosterPlayer } from "@/components/matches/squad-picker";

const EMPTY_SET = new Set<string>();

export function MyMatchMaps() {
  const matchesQ = useQuery({
    queryKey: ["my-map-matches"],
    queryFn: () => listMyMapMatches(),
    retry: 1,
  });
  const matches = useMemo(() => matchesQ.data ?? [], [matchesQ.data]);
  const [chosen, setChosen] = useState<string | null>(null);
  const activeMatchId =
    chosen && matches.some((m) => m.id === chosen) ? chosen : (matches[0]?.id ?? null);

  // The section stays hidden when the player has no tagged matches yet (or if
  // the maps data source fails) so My Stats never breaks because of maps.
  if (matchesQ.isLoading || matchesQ.error || matches.length === 0) return null;

  return (
    <Card>
      <CardHeader className="flex flex-col gap-3 space-y-0 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <CardTitle className="text-sm">My match maps</CardTitle>
          <p className="mt-1 text-xs text-muted-foreground">
            Your own actions on the pitch — pick a match, then a map.
          </p>
        </div>
        <Select value={activeMatchId ?? undefined} onValueChange={setChosen}>
          <SelectTrigger className="w-full sm:w-80">
            <SelectValue placeholder="Choose a match" />
          </SelectTrigger>
          <SelectContent>
            {matches.map((m) => (
              <SelectItem key={m.id} value={m.id}>
                vs {m.opponent_name} · {m.kickoff_at.slice(0, 10)}
                {m.score_own != null && m.score_opponent != null
                  ? ` · ${m.score_own}–${m.score_opponent}`
                  : ""}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </CardHeader>
      <CardContent className="min-w-0">
        {activeMatchId ? (
          <MyMatchMapPanel matchId={activeMatchId} matches={matches} />
        ) : null}
      </CardContent>
    </Card>
  );
}

function MyMatchMapPanel({
  matchId,
  matches,
}: {
  matchId: string;
  matches: MyMapMatchListItem[];
}) {
  const q = useQuery({
    queryKey: ["my-match-map", matchId],
    queryFn: () => getMyMatchMapData({ data: { matchId } }),
  });

  const maps = useMemo(() => sortMaps(listMaps()), []);
  const [activeMapId, setActiveMapId] = useState<string>(maps[0]?.id ?? "pass-map");
  const map = getMap(activeMapId) ?? maps[0];
  const [hidden, setHidden] = useState<ReadonlySet<string>>(() => new Set<string>());
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set<string>());

  // Sides swap at half time — normalize so the player always attacks right,
  // using the analyst's stored direction for this match when it is set.
  const events = useMemo(
    () =>
      orientEvents(
        (q.data?.events ?? []) as unknown as OverlayEvent[],
        q.data?.match?.attack_direction ?? null,
      ),
    [q.data],
  );
  const roster = useMemo(
    () => (q.data?.roster ?? []) as unknown as RosterPlayer[],
    [q.data],
  );
  const rosterMap = useMemo(() => new Map(roster.map((r) => [r.id, r])), [roster]);

  // Per-map counts power the picker labels ("Pass Map · 42").
  const countsByMap = useMemo(() => {
    const out = new Map<string, number>();
    for (const def of maps) {
      const allowed = new Set<string>(def.eventTypes as readonly string[]);
      let n = 0;
      for (const e of events) {
        if (!allowed.has(e.event_type)) continue;
        if (def.filter && !def.filter(e)) continue;
        n++;
      }
      out.set(def.id, n);
    }
    return out;
  }, [events, maps]);

  // Events in scope for the active map (before legend toggles).
  const mapEvents = useMemo(() => {
    if (!map) return [] as OverlayEvent[];
    const allowed = new Set<string>(map.eventTypes as readonly string[]);
    return selectMapEvents(events, map);
  }, [events, map]);

  const legendCounts = useMemo(() => {
    const out: Record<string, number> = {};
    for (const it of map?.legend ?? []) {
      if (it.match) out[it.label] = mapEvents.filter(it.match).length;
    }
    return out;
  }, [map, mapEvents]);

  const visibleEvents = useMemo(() => {
    const preds = (map?.legend ?? [])
      .filter((it) => it.match && hidden.has(it.label))
      .map((it) => it.match!);
    if (preds.length === 0) return mapEvents;
    return mapEvents.filter((e) => !preds.some((p) => p(e)));
  }, [map, mapEvents, hidden]);

  const onChangeMap = useCallback((id: string) => {
    setActiveMapId(id);
    setHidden(new Set<string>());
    setSelectedIds(new Set<string>());
    setHoveredId(null);
  }, []);
  const onToggleLegend = useCallback((label: string) => {
    setHidden((prev) => {
      const next = new Set(prev);
      if (next.has(label)) next.delete(label);
      else next.add(label);
      return next;
    });
  }, []);
  const onSelect = useCallback((id: string, opts?: { additive?: boolean }) => {
    setSelectedIds((prev) => {
      if (opts?.additive) {
        const next = new Set(prev);
        if (next.has(id)) next.delete(id);
        else next.add(id);
        return next;
      }
      return new Set([id]);
    });
  }, []);

  if (q.isLoading) return <LoadingRows rows={3} />;
  if (q.error) return <ErrorState message={(q.error as Error).message} reset={() => q.refetch()} />;

  const meta = matches.find((m) => m.id === matchId);
  const groups = groupMaps(maps);

  return (
    <TooltipProvider delayDuration={200}>
      <MapProvider>
        <MapViewportProvider>
          <div className="flex min-w-0 flex-col gap-4">
            <div className="flex flex-wrap items-center gap-2">
              <Select value={map?.id} onValueChange={onChangeMap}>
                <SelectTrigger className="w-full sm:w-72">
                  <SelectValue placeholder="Choose a map" />
                </SelectTrigger>
                <SelectContent>
                  {groups.map((g) => (
                    <SelectGroup key={g.key}>
                      <SelectLabel>{g.label}</SelectLabel>
                      {g.maps.map((def) => (
                        <SelectItem key={def.id} value={def.id}>
                          {def.title} · {countsByMap.get(def.id) ?? 0}
                        </SelectItem>
                      ))}
                    </SelectGroup>
                  ))}
                </SelectContent>
              </Select>
              <Badge variant="secondary" className="tabular-nums">
                {visibleEvents.length} events
              </Badge>
              {meta && (
                <span className="text-xs text-muted-foreground">
                  {meta.minutes_played} min played
                  {meta.is_starter ? " · starter" : " · substitute"}
                </span>
              )}
            </div>

            {map ? (
              <VizStageCard
                map={map}
                events={visibleEvents}
                roster={rosterMap}
                hoveredId={hoveredId}
                selectedIds={selectedIds}
                bookmarkedIds={EMPTY_SET}
                onHover={setHoveredId}
                onSelect={onSelect}
                hiddenLegend={hidden}
                onToggleLegend={onToggleLegend}
                legendCounts={legendCounts}
                filename={`my-${map.id}-${matchId}`}
              />
            ) : null}

            {mapEvents.length === 0 && (
              <p className="text-xs text-muted-foreground">
                No events of this type were tagged for you in this match — try another map.
              </p>
            )}
          </div>
        </MapViewportProvider>
      </MapProvider>
    </TooltipProvider>
  );
}
