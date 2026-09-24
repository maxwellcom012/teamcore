// Individual Analysis card.
//
// Workflow order (numbers → context → spatial location → video evidence):
//   1. header identity + participation
//   2. analytical summary, key strengths, development areas
//   3. position radar + key statistics (clickable → event map)
//   4. xG block and detailed tables
//   5. heatmap + match trend
//   6. event maps (mounted on demand) → video clips

import { useCallback, useMemo, useRef, useState } from "react";
import { ChevronDown, MapPinned } from "lucide-react";

import type {
  AnalysisMatch,
  MetricDrilldown,
  PlayerAnalysis,
  PlayerAnalysisDataset,
  PositionTemplate,
  RadarScore,
} from "@/lib/player-analysis";
import { buildPlayerProfile } from "@/lib/player-analysis";
import { Button } from "@/components/ui/button";
import { KeyStats, PlayerSectionTable, playerSections } from "./analysis-sections";
import { AnalysisRadar } from "./analysis-radar";
import { TouchHeatmap } from "./touch-heatmap";
import { MatchTrend } from "./match-trend";
import { PlayerEventMap, type EventMapFocus } from "./event-map/player-event-map";
import { ProfileSummary } from "./profile-summary";
import { XgBlock } from "./xg-block";
import type { DisplayMode } from "./metric-format";
import { fmtInt } from "./metric-format";

export function IndividualCard({
  player,
  template,
  scores,
  mode,
  dataset,
  matches,
}: {
  player: PlayerAnalysis;
  template: PositionTemplate;
  scores: RadarScore[];
  mode: DisplayMode;
  dataset: PlayerAnalysisDataset;
  matches: AnalysisMatch[];
}) {
  const [mapsOpen, setMapsOpen] = useState(false);
  const [focus, setFocus] = useState<EventMapFocus | undefined>();
  const mapsRef = useRef<HTMLDivElement | null>(null);

  const profile = useMemo(
    () => buildPlayerProfile(player, template, scores),
    [player, template, scores],
  );

  /** Metric drill-down: open the event map area on the requested map. */
  const openMap = useCallback((d: MetricDrilldown) => {
    setMapsOpen(true);
    setFocus({ ...d, nonce: Date.now() });
    requestAnimationFrame(() =>
      mapsRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }),
    );
  }, []);

  return (
    <section className="rounded-lg border bg-card">
      {/* 1 — Header */}
      <header className="flex flex-wrap items-baseline gap-x-3 gap-y-1 border-b px-4 py-3">
        <h3 className="text-base font-semibold leading-tight">{player.name}</h3>
        <span className="text-xs text-muted-foreground">
          {player.position ?? "—"} · {template.label}
          {player.jerseyNumber != null ? ` · #${player.jerseyNumber}` : ""}
        </span>
        <span className="ml-auto text-xs tabular-nums text-muted-foreground">
          {fmtInt(player.matches)} matches · {fmtInt(player.minutes)} min ·{" "}
          {fmtInt(player.starts)} starts
          {player.minutesPerMatch != null && ` · ${Math.round(player.minutesPerMatch)} min/match`}
        </span>
      </header>

      {/* 2 — Analytical profile */}
      <div className="border-b bg-muted/10 px-4 py-3">
        <ProfileSummary profile={profile} onOpenMap={openMap} />
      </div>

      {/* 3 — Radar + key statistics */}
      <div className="grid gap-4 px-4 py-4 md:grid-cols-2">
        <div className="flex items-center justify-center">
          <div className="w-full max-w-[340px]">
            <AnalysisRadar
              series={[{ id: player.playerId, label: player.name, scores }]}
              compact
            />
          </div>
        </div>
        <div>
          <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Key Statistics {mode === "per90" ? "(per 90)" : "(total)"}
          </p>
          <KeyStats
            player={player}
            metricIds={template.key}
            mode={mode}
            onOpenMap={openMap}
          />
        </div>
      </div>

      {/* 4 — Expected Goals + detailed tables */}
      <div className="border-t px-4 py-4">
        <XgBlock events={player.events} minutes={player.minutes} />
      </div>

      <div className="grid grid-cols-[minmax(0,1fr)] gap-3 border-t px-4 py-4 lg:grid-cols-2">
        {playerSections(player).map((sec) => (
          <PlayerSectionTable key={sec.key} label={sec.label} values={sec.values} mode={mode} />
        ))}
      </div>

      {/* 5 — Heatmap + trend */}
      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 border-t px-4 py-4 lg:grid-cols-2">
        <TouchHeatmap events={player.events} matches={matches} />
        <MatchTrend dataset={dataset} playerId={player.playerId} matches={matches} />
      </div>

      {/* 6 — Event maps → video clips, mounted only when requested */}
      <div ref={mapsRef} className="border-t px-4 py-4">
        {mapsOpen ? (
          <PlayerEventMap events={player.events} matches={matches} focus={focus} />
        ) : (
          <Button
            variant="outline"
            size="sm"
            className="w-full justify-center text-xs"
            onClick={() => setMapsOpen(true)}
          >
            <MapPinned className="mr-1.5 h-3.5 w-3.5" />
            Open event maps &amp; video clips
            <ChevronDown className="ml-1.5 h-3.5 w-3.5" />
          </Button>
        )}
      </div>
    </section>
  );
}
