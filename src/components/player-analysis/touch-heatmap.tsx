// Player touch heatmap — smooth spatial density of the player's ACTUAL event
// locations, in the exact filtered scope of Player Analysis (player, matches,
// season, venue, attacking-direction normalization already applied upstream).
//
// Rendering and density estimation live in reusable pieces:
//   lib/player-analysis/core/heatmap.ts  → selection + KDE (pure)
//   components/analysis/heatmap/*        → pitch + density renderer
// so the same system can later drive player/match/team comparison views.

import { useMemo, useState } from "react";
import { Play, VideoOff } from "lucide-react";

import type { AnalysisEvent, AnalysisMatch } from "@/lib/player-analysis";
import {
  HEATMAP_CATEGORIES,
  matchCountOf,
  selectHeatmapPoints,
  type HeatmapCategory,
  type HeatmapHalf,
  type HeatmapMode,
  type HeatmapPoint,
} from "@/lib/player-analysis/core/heatmap";
import { DensityHeatmap, HEAT_LEGEND_CSS } from "@/components/analysis/heatmap/density-heatmap";
import { useMultiMatchClip } from "@/components/matches/maps/video/multi-match-clip-provider";
import type { OverlayEvent } from "@/components/matches/tagging/event-selection";
import { eventTypeLabel, minuteLabel, outcomeLabel } from "./event-map/event-map-marker";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const HALVES: ReadonlyArray<{ id: HeatmapHalf; label: string }> = [
  { id: "all", label: "Full Match" },
  { id: "first_half", label: "1st Half" },
  { id: "second_half", label: "2nd Half" },
];

const MODES: ReadonlyArray<{ id: HeatmapMode; label: string; hint: string }> = [
  { id: "relative", label: "Relative Activity", hint: "Density as a share of this player's peak" },
  { id: "absolute", label: "Absolute Activity", hint: "Actions per match against a fixed scale" },
];

/** Video availability is the stored timestamp, never a derived clock. */
const hasVideoTiming = (e: AnalysisEvent) =>
  typeof e.video_start_ms === "number" && Number.isFinite(e.video_start_ms);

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
  };
}

export function TouchHeatmap({
  events,
  matches = [],
}: {
  events: AnalysisEvent[];
  matches?: AnalysisMatch[];
}) {
  const clip = useMultiMatchClip();
  const [category, setCategory] = useState<HeatmapCategory>("all");
  const [half, setHalf] = useState<HeatmapHalf>("all");
  const [mode, setMode] = useState<HeatmapMode>("relative");
  const [zone, setZone] = useState<{ x: number; y: number; points: HeatmapPoint[] } | null>(null);

  const halvesAvailable = useMemo(
    () => new Set(events.map((e) => e.period)),
    [events],
  );

  const points = useMemo(
    () => selectHeatmapPoints(events, category, half),
    [events, category, half],
  );
  const matchCount = useMemo(() => matchCountOf(points), [points]);

  const matchLabel = useMemo(() => {
    const m = new Map<string, string>();
    for (const mm of matches) {
      const date = mm.kickoff_at ? new Date(mm.kickoff_at).toISOString().slice(0, 10) : "";
      m.set(mm.id, `${mm.opponent_name ?? "Opponent"}${date ? ` · ${date}` : ""}`);
    }
    return m;
  }, [matches]);

  const pill = (active: boolean) =>
    cn(
      "rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition-colors",
      active ? "border-primary bg-primary/10 text-primary" : "text-muted-foreground hover:bg-muted",
    );

  return (
    <div className="flex min-w-0 flex-col gap-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          Touch Heatmap
        </p>
        <div className="flex flex-wrap gap-1">
          {MODES.map((m) => (
            <button
              key={m.id}
              type="button"
              title={m.hint}
              onClick={() => setMode(m.id)}
              className={pill(mode === m.id)}
            >
              {m.label}
            </button>
          ))}
        </div>
      </div>

      <div className="flex flex-wrap gap-1">
        {HEATMAP_CATEGORIES.map((c) => (
          <button
            key={c.id}
            type="button"
            onClick={() => {
              setCategory(c.id);
              setZone(null);
            }}
            className={pill(category === c.id)}
          >
            {c.label}
            <span className="ml-1 tabular-nums opacity-70">
              {selectHeatmapPoints(events, c.id, half).length}
            </span>
          </button>
        ))}
        <span className="mx-1 w-px self-stretch bg-border" />
        {HALVES.filter((h) => h.id === "all" || halvesAvailable.has(h.id)).map((h) => (
          <button
            key={h.id}
            type="button"
            onClick={() => {
              setHalf(h.id);
              setZone(null);
            }}
            className={pill(half === h.id)}
          >
            {h.label}
          </button>
        ))}
      </div>

      <div className="rounded-md border bg-muted/20 p-2">
        <DensityHeatmap
          points={points}
          mode={mode}
          matchCount={matchCount}
          onInspect={(info) => setZone(info.points.length > 0 ? info : null)}
        />
      </div>

      <div className="flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
        <span className="tabular-nums">
          {points.length} actions · {matchCount} match{matchCount === 1 ? "" : "es"} ·{" "}
          {mode === "absolute" ? "Absolute Activity (per match)" : "Relative Activity (0–100%)"}
        </span>
        <span className="ml-auto flex items-center gap-1">
          Low
          <span
            className="inline-block h-2 w-24 rounded-full"
            style={{ background: `linear-gradient(to right, ${HEAT_LEGEND_CSS})` }}
          />
          High
        </span>
      </div>

      {points.length === 0 && (
        <p className="text-xs text-muted-foreground">
          No event locations recorded for this player in the selected scope.
        </p>
      )}

      {zone && (
        <div className="rounded-md border bg-card p-2">
          <div className="mb-1 flex items-center justify-between gap-2">
            <p className="text-[11px] font-semibold">
              {zone.points.length} action{zone.points.length === 1 ? "" : "s"} in this zone
            </p>
            <Button
              size="sm"
              variant="ghost"
              className="h-6 px-2 text-[11px]"
              onClick={() => setZone(null)}
            >
              Close
            </Button>
          </div>
          <ul className="max-h-40 divide-y overflow-y-auto text-[11px]">
            {zone.points.slice(0, 40).map((p) => {
              const playable = hasVideoTiming(p.event) && !!clip;
              return (
                <li key={p.id} className="flex items-center gap-2 py-1">
                  <span className="font-medium">{eventTypeLabel(p.event)}</span>
                  <span className="text-muted-foreground">
                    {matchLabel.get(p.event.match_id) ?? "Match"} · {minuteLabel(p.event)} ·{" "}
                    {outcomeLabel(p.event)}
                  </span>
                  <Button
                    size="sm"
                    variant={playable ? "outline" : "ghost"}
                    disabled={!playable}
                    className="ml-auto h-6 px-2 text-[11px]"
                    onClick={() => clip?.openClip(p.event.match_id, toOverlayEvent(p.event))}
                  >
                    {playable ? (
                      <>
                        <Play className="mr-1 h-3 w-3" /> Clip
                      </>
                    ) : (
                      <>
                        <VideoOff className="mr-1 h-3 w-3" /> No video
                      </>
                    )}
                  </Button>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}
