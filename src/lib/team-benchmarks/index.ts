import { summariseXG, type XgEvent } from "@/lib/analytics/xg";
import {
  buildScales,
  comparableValue,
  getMetric,
  scoreValue,
  type MetricScale,
  type PlayerAnalysis,
  type TemplateId,
} from "@/lib/player-analysis";

export type BenchmarkGroupId =
  | "goalkeeper"
  | "center_back"
  | "full_back"
  | "midfielder"
  | "attacking_midfielder"
  | "striker";

export interface BenchmarkMetric {
  id: string;
  label: string;
  kind?: "count" | "percent" | "value";
  lowerIsBetter?: boolean;
}

export interface BenchmarkGroup {
  id: BenchmarkGroupId;
  label: string;
  templates: TemplateId[];
  metrics: BenchmarkMetric[];
  scatter: { x: string; y: string; xLabel: string; yLabel: string };
}

export interface BenchmarkValue {
  value: number | null;
  percentile: number | null;
  raw: number | null;
  kind: "count" | "percent" | "value";
  unit?: string;
  lowSample?: boolean;
  reliability?: string;
}

export interface BenchmarkPlayer {
  id: string;
  name: string;
  position: string | null;
  minutes: number;
  metrics: Record<string, BenchmarkValue>;
}

const metric = (id: string, label?: string): BenchmarkMetric => ({
  id,
  label: label ?? getMetric(id)?.label ?? id,
  kind: getMetric(id)?.kind,
  lowerIsBetter: getMetric(id)?.lowerIsBetter,
});

export const BENCHMARK_GROUPS: BenchmarkGroup[] = [
  {
    id: "goalkeeper",
    label: "Goalkeepers",
    templates: ["goalkeeper"],
    metrics: ["saves", "goals_conceded", "pass_accuracy", "long_balls", "long_ball_accuracy", "clearances"].map((id) => metric(id)),
    scatter: { x: "pass_accuracy", y: "saves", xLabel: "Pass accuracy", yLabel: "Saves / 90" },
  },
  {
    id: "center_back",
    label: "Centre Backs",
    templates: ["center_back"],
    metrics: ["clearances", "blocks", "interceptions", "aerial_duel_success", "duel_success", "pass_accuracy", "progressive_passes"].map((id) => metric(id)),
    scatter: { x: "pass_accuracy", y: "interceptions", xLabel: "Pass accuracy", yLabel: "Interceptions / 90" },
  },
  {
    id: "full_back",
    label: "Full Backs",
    templates: ["full_back"],
    metrics: ["crosses", "cross_accuracy", "progressive_passes", "tackles", "interceptions", "duel_success", "final_third_passes"].map((id) => metric(id)),
    scatter: { x: "progressive_passes", y: "interceptions", xLabel: "Progressive passes / 90", yLabel: "Interceptions / 90" },
  },
  {
    id: "midfielder",
    label: "Central & Defensive Midfielders",
    templates: ["defensive_midfielder", "central_midfielder"],
    metrics: ["pass_accuracy", "progressive_passes", "forward_passes", "final_third_passes", "possession_won", "duel_success", "turnover_balance"].map((id) => metric(id)),
    scatter: { x: "progressive_passes", y: "possession_won", xLabel: "Progressive passes / 90", yLabel: "Possession won / 90" },
  },
  {
    id: "attacking_midfielder",
    label: "Attacking Midfielders & Wingers",
    templates: ["attacking_midfielder", "winger"],
    metrics: ["key_passes", "chances_created", "through_balls", "crosses", "cross_accuracy", "successful_dribbles", "dribble_success", "final_third_passes", "assists"].map((id) => metric(id)),
    scatter: { x: "chances_created", y: "successful_dribbles", xLabel: "Chances created / 90", yLabel: "Successful dribbles / 90" },
  },
  {
    id: "striker",
    label: "Strikers",
    templates: ["striker"],
    metrics: [
      metric("goals"),
      metric("shots"),
      metric("shots_on_target"),
      metric("shot_accuracy"),
      { id: "xg", label: "xG", kind: "count" },
      { id: "xg_per_shot", label: "xG / Shot", kind: "value" },
      metric("box_touches"),
      metric("assists"),
      metric("defensive_actions"),
    ],
    scatter: { x: "xg", y: "goals", xLabel: "xG / 90", yLabel: "Goals / 90" },
  },
];

function xgValues(player: PlayerAnalysis) {
  const summary = summariseXG(player.events as unknown as XgEvent[], player.minutes);
  return {
    xg: { value: summary.xgPer90, raw: summary.totalXg },
    xg_per_shot: { value: summary.xgPerShot, raw: summary.xgPerShot },
  };
}

function percentile(value: number | null, values: readonly number[], lowerIsBetter = false) {
  if (value == null || values.length < 3) return null;
  const below = values.filter((candidate) => candidate < value).length;
  const equal = values.filter((candidate) => candidate === value).length;
  const rank = ((below + equal / 2) / values.length) * 100;
  return Math.round((lowerIsBetter ? 100 - rank : rank) * 10) / 10;
}

export function buildBenchmarkRows(
  allPlayers: PlayerAnalysis[],
  group: BenchmarkGroup,
  minimumMinutes: number,
): BenchmarkPlayer[] {
  const cohort = allPlayers.filter(
    (player) => group.templates.includes(player.templateId as TemplateId) && player.minutes >= minimumMinutes,
  );
  const standardIds = group.metrics.map((m) => m.id).filter((id) => id !== "xg" && id !== "xg_per_shot");
  const scales = buildScales(standardIds, cohort);

  const xgByPlayer = new Map(cohort.map((player) => [player.playerId, xgValues(player)]));
  for (const id of ["xg", "xg_per_shot"] as const) {
    if (!group.metrics.some((m) => m.id === id)) continue;
    const values = cohort.map((p) => xgByPlayer.get(p.playerId)?.[id].value ?? null).filter((v): v is number => v != null && Number.isFinite(v));
    scales[id] = values.length >= 3
      ? { metricId: id, basis: "cohort", lo: Math.min(...values), hi: Math.max(...values), cohortSize: values.length }
      : { metricId: id, basis: "reference", lo: 0, hi: id === "xg" ? 1 : 0.5, cohortSize: 0 };
  }

  return cohort.map((player) => {
    const values: Record<string, BenchmarkValue> = {};
    const xg = xgByPlayer.get(player.playerId);
    for (const spec of group.metrics) {
      if (spec.id === "xg" || spec.id === "xg_per_shot") {
        const metricValues = cohort
          .map((candidate) => xgByPlayer.get(candidate.playerId)?.[spec.id].value ?? null)
          .filter((value): value is number => value != null && Number.isFinite(value));
        const value = xg?.[spec.id].value ?? null;
        values[spec.id] = {
          value,
          raw: xg?.[spec.id].raw ?? null,
          percentile: percentile(value, metricValues, spec.lowerIsBetter),
          kind: spec.kind ?? "value",
        };
        continue;
      }
      const source = player.metrics[spec.id];
      const reliable = source?.reliability !== "unreliable";
      const value = reliable ? comparableValue(source) : null;
      values[spec.id] = {
        value,
        raw: source?.raw ?? null,
        percentile: reliable
          ? percentile(
              value,
              cohort
                .map((candidate) => comparableValue(candidate.metrics[spec.id]))
                .filter((candidate): candidate is number => candidate != null && Number.isFinite(candidate)),
              spec.lowerIsBetter,
            )
          : null,
        kind: source?.kind ?? spec.kind ?? "value",
        unit: source?.unit,
        lowSample: source?.lowSample,
        reliability: source?.reliability,
      };
    }
    return { id: player.playerId, name: player.name, position: player.position, minutes: player.minutes, metrics: values };
  });
}

export function sortBenchmarkRows(rows: BenchmarkPlayer[], metricId: string): BenchmarkPlayer[] {
  return [...rows].sort((a, b) => (b.metrics[metricId]?.percentile ?? -1) - (a.metrics[metricId]?.percentile ?? -1));
}
