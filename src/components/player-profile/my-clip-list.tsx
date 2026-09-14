// My Stats → My video clips.
//
// A flat, mobile-friendly list of the player's OWN tagged moments that carry a
// video timestamp, grouped by match. One tap opens the shared clip player used
// by the tagging workspace and the visualization centre — same resolver, same
// overlay.

import { useMemo, useState } from "react";
import { Play, Video } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/common/empty-state";
import { LoadingRows } from "@/components/common/loading-state";
import { ErrorState } from "@/components/common/error-state";
import { useMultiMatchClip } from "@/components/matches/maps/video/multi-match-clip-provider";
import type { OverlayEvent } from "@/components/matches/tagging/event-selection";
import type { AnalysisEvent, AnalysisMatch } from "@/lib/player-analysis";

import { useMyAnalysis } from "./use-my-analysis";

function toOverlayEvent(e: AnalysisEvent): OverlayEvent {
  return {
    id: e.id,
    event_type: e.event_type,
    outcome: e.outcome,
    minute: e.minute,
    second: e.second ?? 0,
    period: e.period,
    side: e.side,
    player_id: e.player_id,
    related_player_id: e.related_player_id,
    possession_id: null,
    x_start: e.x_start,
    y_start: e.y_start,
    x_end: e.x_end,
    y_end: e.y_end,
    video_source_id: e.video_source_id ?? null,
    video_start_ms: e.video_start_ms ?? null,
    video_end_ms: e.video_end_ms ?? null,
  } as OverlayEvent;
}

function label(type: string): string {
  return type.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

export function MyClipList() {
  const { isLoading, error, refetch, player, engine } = useMyAnalysis();
  const clip = useMultiMatchClip();
  const [openMatch, setOpenMatch] = useState<string | null>(null);

  const matches: AnalysisMatch[] = engine?.scope.matches ?? [];
  const groups = useMemo(() => {
    const mine = (player?.events ?? []).filter((e) => e.video_start_ms != null);
    const byMatch = new Map<string, AnalysisEvent[]>();
    for (const e of mine) {
      const list = byMatch.get(e.match_id);
      if (list) list.push(e);
      else byMatch.set(e.match_id, [e]);
    }
    return [...byMatch.entries()]
      .map(([matchId, events]) => ({
        matchId,
        match: matches.find((m) => m.id === matchId) ?? null,
        events: events.sort((a, b) => a.minute - b.minute || (a.second ?? 0) - (b.second ?? 0)),
      }))
      .sort((a, b) => ((a.match?.kickoff_at ?? "") < (b.match?.kickoff_at ?? "") ? 1 : -1));
  }, [player, matches]);

  const untimed = (player?.events ?? []).filter((e) => e.video_start_ms == null).length;

  if (isLoading) return <LoadingRows rows={3} />;
  if (error) return <ErrorState message={error.message} reset={refetch} />;

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-sm">My video clips</CardTitle>
        <p className="text-xs text-muted-foreground">
          Every one of your tagged moments that has a video timestamp — tap to watch.
        </p>
      </CardHeader>
      <CardContent className="min-w-0">
        {groups.length === 0 ? (
          <EmptyState
            icon={Video}
            title="No video moments yet"
            description={
              untimed > 0
                ? `${untimed} of your actions were tagged without a video timestamp, so they cannot be played back.`
                : "Your clips appear here once your matches are tagged with video."
            }
          />
        ) : (
          <div className="flex flex-col gap-2">
            {groups.map((g) => {
              const open = openMatch === g.matchId;
              return (
                <div key={g.matchId} className="rounded-md border">
                  <button
                    type="button"
                    onClick={() => setOpenMatch(open ? null : g.matchId)}
                    className="flex w-full flex-wrap items-center gap-2 px-3 py-2 text-left"
                  >
                    <span className="text-xs font-medium">
                      vs {g.match?.opponent_name ?? "Unknown"}
                    </span>
                    <span className="text-[11px] text-muted-foreground">
                      {g.match?.kickoff_at?.slice(0, 10) ?? ""}
                    </span>
                    <Badge variant="secondary" className="ml-auto tabular-nums">
                      {g.events.length} clips
                    </Badge>
                  </button>
                  {open && (
                    <ul className="divide-y border-t">
                      {g.events.map((e) => (
                        <li
                          key={e.id}
                          className="flex items-center gap-2 px-3 py-1.5 text-xs"
                        >
                          <span className="w-12 shrink-0 tabular-nums text-muted-foreground">
                            {e.minute}&#39;
                          </span>
                          <span className="min-w-0 flex-1 truncate">
                            {label(e.event_type)}
                            <span className="text-muted-foreground"> · {e.outcome}</span>
                          </span>
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-7 px-2"
                            onClick={() => clip?.openClip(e.match_id, toOverlayEvent(e))}
                          >
                            <Play className="mr-1 h-3 w-3" />
                            Play
                          </Button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              );
            })}
            {untimed > 0 && (
              <p className="text-[11px] text-muted-foreground">
                {untimed} further actions were tagged without a video timestamp.
              </p>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
