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
  /** Readable block heading used to group metrics in the UI. */
  block?: string;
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
  jerseyNumber?: number | null;
  /** True when the player joins this group through their secondary position. */
  viaSecondary?: boolean;
  minutes: number;
  metrics: Record<string, BenchmarkValue>;
}

const metric = (id: string, block?: string, label?: string): BenchmarkMetric => ({
  id,
  label: label ?? getMetric(id)?.label ?? id,
  kind: getMetric(id)?.kind,
  lowerIsBetter: getMetric(id)?.lowerIsBetter,
  section: getMetric(id)?.section,
  block,
});

const block = (name: string, ids: string[]): BenchmarkMetric[] => ids.map((id) => metric(id, name));

/** Metrics derived at read time from the xG model plus existing counting metrics. */
export const DERIVED_METRIC_IDS = ["xg", "xg_per_shot", "goals_minus_xg", "goal_contributions"] as const;
type DerivedMetricId = (typeof DERIVED_METRIC_IDS)[number];

const derived = (id: DerivedMetricId, label: string, kind: "count" | "value", blockName: string): BenchmarkMetric => ({
  id,
  label,
  kind,
  section: "attacking",
  block: blockName,
});

const OUTPUT = "Attacking output";
const CREATION = "Creation";
const CARRY = "Carrying & crosses";

export const BENCHMARK_GROUPS: BenchmarkGroup[] = [
  {
    id: "goalkeeper",
    label: "Goalkeepers",
    templates: ["goalkeeper"],
    metrics: [
      ...block("Shot stopping", ["saves", "goals_conceded"]),
      ...block("Distribution", ["pass_accuracy", "long_balls", "long_ball_accuracy", "clearances"]),
    ],
  },
  {
    id: "center_back",
    label: "Centre Backs",
    templates: ["center_back"],
    metrics: [
      ...block("Defending", ["clearances", "blocks", "interceptions"]),
      ...block("Duels", ["aerial_duel_success", "duel_success"]),
      ...block("Passing", ["pass_accuracy", "progressive_passes"]),
    ],
  },
  {
    id: "full_back",
    label: "Full Backs",
    templates: ["full_back"],
    metrics: [
      ...block("Attacking contribution", ["crosses", "cross_accuracy", "progressive_passes", "final_third_passes"]),
      ...block("Defending", ["tackles", "interceptions", "duel_success"]),
    ],
  },
  {
    id: "midfielder",
    label: "Central & Defensive Midfielders",
    templates: ["defensive_midfielder", "central_midfielder"],
    metrics: [
      ...block("Passing", ["pass_accuracy", "progressive_passes", "forward_passes", "final_third_passes"]),
      ...block("Defending & security", ["possession_won", "duel_success", "turnover_balance"]),
      ...block(OUTPUT, ["goals"]),
      derived("goal_contributions", "G + A", "count", OUTPUT),
    ],
  },
  {
    id: "attacking_midfielder",
    label: "Attacking Midfielders & Wingers",
    templates: ["attacking_midfielder", "winger"],
    metrics: [
      ...block(OUTPUT, ["goals"]),
      derived("xg", "xG", "count", OUTPUT),
      derived("goals_minus_xg", "Goals − xG per 90", "value", OUTPUT),
      derived("goal_contributions", "G + A", "count", OUTPUT),
      ...block(OUTPUT, ["shots", "shots_on_target", "box_touches"]),
      ...block(CREATION, ["key_passes", "chances_created", "through_balls", "assists", "final_third_passes"]),
      ...block(CARRY, ["successful_dribbles", "dribble_success", "crosses", "cross_accuracy"]),
    ],
  },
  {
    id: "striker",
    label: "Strikers",
    templates: ["striker"],
    metrics: [
      ...block(OUTPUT, ["goals"]),
      derived("xg", "xG", "count", OUTPUT),
      derived("goals_minus_xg", "Goals − xG per 90", "value", OUTPUT),
      derived("xg_per_shot", "xG / Shot", "value", OUTPUT),
      derived("goal_contributions", "G + A", "count", OUTPUT),
      ...block(OUTPUT, ["shots", "shots_on_target", "shot_accuracy", "box_touches"]),
      ...block(CREATION, ["assists"]),
      ...block("Defending", ["defensive_actions"]),
    ],
  },
];


/** Below this number of shots an xG-based figure is noise, not a trait. */
const LOW_SHOT_SAMPLE = 10;

interface DerivedValue {
  value: number | null;
  raw: number | null;
  lowSample?: boolean;
}

/**
 * Read-time derived metrics. No stored figure changes: xG comes from the single
 * shared xG model, Goals and Assists from the same counting metrics shown in the
 * table, so the difference and the columns can never disagree.
 */
function derivedValues(player: PlayerAnalysis): Record<DerivedMetricId, DerivedValue> {
  const summary = summariseXG(player.events as unknown as XgEvent[], player.minutes);
  const minutes = player.minutes;
  const per90 = (total: number | null) =>
    total == null || minutes <= 0 ? null : Math.round(((total * 90) / minutes) * 1000) / 1000;
  const goals = player.metrics["goals"]?.raw ?? null;
  const assists = player.metrics["assists"]?.raw ?? null;
  const contributions = goals == null && assists == null ? null : (goals ?? 0) + (assists ?? 0);
  const difference = goals == null ? null : Math.round((goals - summary.totalXg) * 1000) / 1000;
  const lowSample = summary.shotsWithValue < LOW_SHOT_SAMPLE;
  return {
    xg: { value: summary.xgPer90, raw: summary.totalXg, lowSample },
    xg_per_shot: { value: summary.xgPerShot, raw: summary.xgPerShot, lowSample },
    goals_minus_xg: { value: per90(difference), raw: per90(difference), lowSample },
    goal_contributions: { value: per90(contributions), raw: contributions, lowSample: false },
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
  includeSecondary = false,
): BenchmarkPlayer[] {
  const inPrimary = (player: PlayerAnalysis) => group.templates.includes(player.templateId as TemplateId);
  const inSecondary = (player: PlayerAnalysis) =>
    includeSecondary && player.secondaryTemplateId != null && group.templates.includes(player.secondaryTemplateId as TemplateId);
  const cohort = allPlayers.filter(
    (player) => (inPrimary(player) || inSecondary(player)) && player.minutes >= minimumMinutes,
  );
  const derivedByPlayer = new Map(cohort.map((player) => [player.playerId, derivedValues(player)]));

  return cohort.map((player) => {
    const values: Record<string, BenchmarkValue> = {};
    const own = derivedByPlayer.get(player.playerId);
    for (const spec of group.metrics) {
      if ((DERIVED_METRIC_IDS as readonly string[]).includes(spec.id)) {
        const derivedId = spec.id as DerivedMetricId;
        const metricValues = cohort
          .map((candidate) => derivedByPlayer.get(candidate.playerId)?.[derivedId].value ?? null)
          .filter((value): value is number => value != null && Number.isFinite(value));
        const value = own?.[derivedId].value ?? null;
        values[spec.id] = {
          value,
          raw: own?.[derivedId].raw ?? null,
          percentile: cohortPercentile(value, metricValues, spec.lowerIsBetter),
          kind: spec.kind ?? "value",
          lowSample: own?.[derivedId].lowSample,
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
    return { id: player.playerId, name: player.name, position: player.position, jerseyNumber: player.jerseyNumber, viaSecondary: !inPrimary(player), minutes: player.minutes, metrics: values };
  });
}

export function sortBenchmarkRows(rows: BenchmarkPlayer[], metricId: string): BenchmarkPlayer[] {
  return [...rows].sort((a, b) => (b.metrics[metricId]?.percentile ?? -1) - (a.metrics[metricId]?.percentile ?? -1));
}

export * from "./development";

/** Displayed figure for a benchmark value: per-90 for counts, the ratio itself otherwise. */
export function displayedNumber(value: BenchmarkValue | undefined): number | null {
  if (!value) return null;
  const shown = value.kind === "count" ? value.value : value.raw;
  return shown != null && Number.isFinite(shown) ? shown : null;
}

/** Linear-interpolated quantile over a sorted-or-unsorted numeric sample. */
export function quantile(values: readonly number[], q: number): number | null {
  const sorted = [...values].filter((v) => Number.isFinite(v)).sort((a, b) => a - b);
  if (sorted.length === 0) return null;
  const position = (sorted.length - 1) * Math.max(0, Math.min(1, q));
  const lower = Math.floor(position);
  const upper = Math.ceil(position);
  if (lower === upper) return sorted[lower];
  return sorted[lower] + (sorted[upper] - sorted[lower]) * (position - lower);
}

export interface MetricDistribution {
  values: number[];
  count: number;
  min: number | null;
  max: number | null;
  median: number | null;
  p25: number | null;
  p75: number | null;
}

/** Descriptive statistics for one metric across the eligible players of a group. */
export function metricDistribution(rows: readonly BenchmarkPlayer[], metricId: string): MetricDistribution {
  const values = rows
    .map((row) => displayedNumber(row.metrics[metricId]))
    .filter((value): value is number => value != null);
  return {
    values,
    count: values.length,
    min: values.length ? Math.min(...values) : null,
    max: values.length ? Math.max(...values) : null,
    median: quantile(values, 0.5),
    p25: quantile(values, 0.25),
    p75: quantile(values, 0.75),
  };
}

/** 1-based rank of a player inside the group for one metric (best = 1). */
export function metricRank(rows: readonly BenchmarkPlayer[], metricId: string, playerId: string): number | null {
  const ranked = rows
    .filter((row) => row.metrics[metricId]?.percentile != null)
    .sort((a, b) => (b.metrics[metricId]!.percentile as number) - (a.metrics[metricId]!.percentile as number));
  const index = ranked.findIndex((row) => row.id === playerId);
  return index === -1 ? null : index + 1;
}

