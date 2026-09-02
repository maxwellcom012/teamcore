// Individual Analysis card: player header, position radar (left), key stats
// (right), detailed section tables, touch heatmap and match trend below.

import type {
  AnalysisMatch,
  PlayerAnalysis,
  PlayerAnalysisDataset,
  PositionTemplate,
  RadarScore,
} from "@/lib/player-analysis";
import { KeyStats, PlayerSectionTable, playerSections } from "./analysis-sections";
import { AnalysisRadar } from "./analysis-radar";
import { TouchHeatmap } from "./touch-heatmap";
import { MatchTrend } from "./match-trend";
import { PlayerEventMap } from "./event-map/player-event-map";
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
  return (
    <section className="rounded-lg border bg-card">
      {/* Header */}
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

      {/* Profile: radar + key stats */}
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
          <KeyStats player={player} metricIds={template.key} mode={mode} />
        </div>
      </div>

      {/* Expected Goals — additional metric alongside goals and shots */}
      <div className="border-t px-4 py-4">
        <XgBlock events={player.events} minutes={player.minutes} />
      </div>

      {/* Detailed sections */}
      <div className="grid gap-3 border-t px-4 py-4 lg:grid-cols-2">
        {playerSections(player).map((sec) => (
          <PlayerSectionTable key={sec.key} label={sec.label} values={sec.values} mode={mode} />
        ))}
      </div>

      {/* Heatmap + trend */}
      <div className="grid gap-4 border-t px-4 py-4 lg:grid-cols-2">
        <TouchHeatmap events={player.events} matches={matches} />
        <MatchTrend dataset={dataset} playerId={player.playerId} matches={matches} />
      </div>

      {/* Interactive event maps → video clips */}
      <div className="border-t px-4 py-4">
        <PlayerEventMap events={player.events} matches={matches} />
      </div>
    </section>
  );
}
