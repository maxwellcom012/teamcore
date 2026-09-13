import { summariseXG, type XgEvent } from "@/lib/analytics/xg";
import {
  comparableValue,
  getMetric,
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
  section?: string;
}

export interface BenchmarkGroup {
  id: BenchmarkGroupId;
  label: string;
  templates: TemplateId[];
  metrics: BenchmarkMetric[];
}

/** Percentile bands used by professional percentile tables (Opta / StatsBomb style). */
export const PERCENTILE_BANDS = [
  { min: 80, label: "Elite", tone: "elite" },
  { min: 60, label: "Above average", tone: "above" },
  { min: 40, label: "Average", tone: "average" },
  { min: 20, label: "Below average", tone: "below" },
  { min: 0, label: "Low", tone: "low" },
] as const;

export type PercentileBand = (typeof PERCENTILE_BANDS)[number];

/** Maps a 0–100 percentile onto its readable band. Returns null when unranked. */
export function percentileBand(percentile: number | null | undefined): PercentileBand | null {
  if (percentile == null || !Number.isFinite(percentile)) return null;
  const clamped = Math.max(0, Math.min(100, percentile));
  return PERCENTILE_BANDS.find((band) => clamped >= band.min) ?? PERCENTILE_BANDS[PERCENTILE_BANDS.length - 1];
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

export function cohortPercentile(value: number | null, values: readonly number[], lowerIsBetter = false) {
  if (value == null || values.length < 3) return null;
  const below = values.filter((candidate) => candidate < value).length;
  const equal = values.filter((candidate) => candidate === value).length;
  const rank = ((below + equal / 2) / values.length) * 100;
  return Math.round((lowerIsBetter ? 100 - rank : rank) * 10) / 10;
}

function reliableMetricValues(cohort: readonly PlayerAnalysis[], metricId: string): number[] {
  return cohort
    .filter((candidate) => candidate.metrics[metricId]?.reliability !== "unreliable")
    .map((candidate) => comparableValue(candidate.metrics[metricId]))
    .filter((candidate): candidate is number => candidate != null && Number.isFinite(candidate));
}

export function buildBenchmarkRows(
  allPlayers: PlayerAnalysis[],
  group: BenchmarkGroup,
  minimumMinutes: number,
): BenchmarkPlayer[] {
  const cohort = allPlayers.filter(
    (player) => group.templates.includes(player.templateId as TemplateId) && player.minutes >= minimumMinutes,
  );
  const xgByPlayer = new Map(cohort.map((player) => [player.playerId, xgValues(player)]));

  return cohort.map((player) => {
    const values: Record<string, BenchmarkValue> = {};
    const xg = xgByPlayer.get(player.playerId);
    for (const spec of group.metrics) {
      if (spec.id === "xg" || spec.id === "xg_per_shot") {
        const xgMetricId: "xg" | "xg_per_shot" = spec.id;
        const metricValues = cohort
          .map((candidate) => xgByPlayer.get(candidate.playerId)?.[xgMetricId].value ?? null)
          .filter((value): value is number => value != null && Number.isFinite(value));
        const value = xg?.[xgMetricId].value ?? null;
        values[spec.id] = {
          value,
          raw: xg?.[xgMetricId].raw ?? null,
          percentile: cohortPercentile(value, metricValues, spec.lowerIsBetter),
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
          ? cohortPercentile(
              value,
              reliableMetricValues(cohort, spec.id),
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
