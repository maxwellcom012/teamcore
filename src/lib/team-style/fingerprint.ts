// Team Style Fingerprint + match-to-match consistency.
//
// A compact, QUANTITATIVE description of how this team plays, derived only from
// the shared Sequence Engine aggregate. No new math, no new event reads, no
// adjectives invented on top of thin data.
//
// Rules:
//   * Every axis states its own definition, its raw value and its sample.
//     An axis with too few measurable sequences is returned as unavailable —
//     never rendered as 0 or as a confident label.
//   * Axes are 0..100 positions on a named spectrum (e.g. patient ↔ direct).
//     They are NOT percentile ranks against other teams: we have no other
//     teams' data, and pretending otherwise would be dishonest.
//   * Consistency is the match-to-match spread of the same rates the engine
//     already publishes per match. Fewer than MIN_CONSISTENCY_MATCHES matches
//     yields no verdict.

import type { SequenceAggregate } from "@/lib/sequences";

export const MIN_AXIS_SAMPLE = 20;
export const MIN_CONSISTENCY_MATCHES = 3;

export type StyleAxisKey =
  | "directness"
  | "verticality"
  | "progression"
  | "buildUpDepth"
  | "finalThirdConversion"
  | "channelBias";

export interface StyleAxis {
  key: StyleAxisKey;
  label: string;
  /** The two ends of the spectrum, low → high. */
  lowLabel: string;
  highLabel: string;
  /** Position on the spectrum, 0..100. null when not measurable. */
  value: number | null;
  /** The underlying raw number, in its own unit, for the audit trail. */
  raw: number | null;
  rawLabel: string;
  sample: number;
  available: boolean;
  /** Why it is unavailable, in plain words. */
  unavailableReason: string | null;
  definition: string;
}

export interface ConsistencyMetric {
  key: string;
  label: string;
  /** Per-match values used, in match order. */
  values: number[];
  mean: number | null;
  /** Population standard deviation of the per-match values. */
  stdDev: number | null;
  /** stdDev ÷ mean — lower is more repeatable. null when mean is 0. */
  variation: number | null;
  verdict: "repeatable" | "variable" | "erratic" | "unavailable";
  matches: number;
}

export interface TeamStyleFingerprint {
  axes: StyleAxis[];
  consistency: ConsistencyMetric[];
  sequences: number;
  matches: number;
  /** True when at least one axis is measurable. */
  available: boolean;
  note: string;
}

const clamp = (v: number) => Math.max(0, Math.min(100, v));

function stats(values: readonly number[]) {
  if (values.length === 0) return { mean: null, stdDev: null, variation: null };
  const mean = values.reduce((a, b) => a + b, 0) / values.length;
  const variance = values.reduce((a, b) => a + (b - mean) ** 2, 0) / values.length;
  const stdDev = Math.sqrt(variance);
  return { mean, stdDev, variation: mean > 0 ? stdDev / mean : null };
}

function consistency(
  key: string,
  label: string,
  values: readonly number[],
): ConsistencyMetric {
  const enough = values.length >= MIN_CONSISTENCY_MATCHES;
  const { mean, stdDev, variation } = enough ? stats(values) : { mean: null, stdDev: null, variation: null };
  const verdict: ConsistencyMetric["verdict"] =
    !enough || variation === null
      ? "unavailable"
      : variation <= 0.25
        ? "repeatable"
        : variation <= 0.5
          ? "variable"
          : "erratic";
  return { key, label, values: [...values], mean, stdDev, variation, verdict, matches: values.length };
}

function axis(
  key: StyleAxisKey,
  label: string,
  lowLabel: string,
  highLabel: string,
  definition: string,
  rawLabel: string,
  raw: number | null,
  sample: number,
  toScale: (raw: number) => number,
): StyleAxis {
  const available = raw !== null && sample >= MIN_AXIS_SAMPLE;
  return {
    key,
    label,
    lowLabel,
    highLabel,
    value: available ? clamp(toScale(raw!)) : null,
    raw: available ? raw : null,
    rawLabel,
    sample,
    available,
    unavailableReason: available
      ? null
      : raw === null
        ? "Not enough tagged coordinates to measure this."
        : `Only ${sample} measurable possessions — needs at least ${MIN_AXIS_SAMPLE}.`,
    definition,
  };
}

export function buildTeamStyleFingerprint(agg: SequenceAggregate): TeamStyleFingerprint {
  const d = agg.distributions;
  const total = agg.summary.total;
  const perMatch = agg.trends.perMatch;

  // Directness: share of possessions finished in 1–2 tagged passes.
  const shortSequences =
    (d.passesPerSequence.find((b) => b.key === "1-2")?.count ?? 0) +
    (d.passesPerSequence.find((b) => b.key === "0")?.count ?? 0);
  const directness = total > 0 ? shortSequences / total : null;

  // Channel bias: how lopsided final-third entries are between left and right.
  const ch = agg.progression.finalThirdChannels;
  const flank = ch.left + ch.right;
  const channelBias = flank > 0 ? Math.abs(ch.left - ch.right) / flank : null;

  const axes: StyleAxis[] = [
    axis(
      "directness",
      "Directness",
      "Patient build-up",
      "Direct play",
      "Share of possessions finished within two tagged passes.",
      "share of possessions",
      directness,
      total,
      (r) => r * 100,
    ),
    axis(
      "verticality",
      "Verticality",
      "Sideways circulation",
      "Straight up the pitch",
      "Forward progress ÷ total ball path across the possession.",
      "forward ÷ path",
      d.avgVerticality.value,
      d.avgVerticality.measurable,
      (r) => r * 100,
    ),
    axis(
      "progression",
      "Ground gained",
      "Stays deep",
      "Advances far",
      "Average ground gained toward goal per possession, as a share of pitch length.",
      "share of pitch length",
      d.avgProgressionDistance.value,
      d.avgProgressionDistance.measurable,
      (r) => r,
    ),
    axis(
      "buildUpDepth",
      "Build-up depth",
      "Starts high",
      "Starts deep",
      "Share of possessions starting in our own defensive third.",
      "share of possessions",
      agg.buildUp.startZones.defensive !== undefined && total > 0
        ? agg.buildUp.startZones.defensive / total
        : null,
      total,
      (r) => r * 100,
    ),
    axis(
      "finalThirdConversion",
      "Final-third conversion",
      "Entries stall",
      "Entries become shots",
      "Share of final-third entries that produced a shot.",
      "share of entries",
      agg.finalThirdQuality[0]?.shotRate.value ?? null,
      agg.finalThirdQuality[0]?.entries ?? 0,
      (r) => r * 100,
    ),
    axis(
      "channelBias",
      "Side preference",
      "Balanced sides",
      "One-sided",
      "Gap between left and right final-third entries, as a share of flank entries.",
      "left/right imbalance",
      channelBias,
      flank,
      (r) => r * 100,
    ),
  ];

  const rate = (pick: (r: (typeof perMatch)[number]) => number | null) =>
    perMatch.map(pick).filter((v): v is number => v !== null);

  return {
    axes,
    consistency: [
      consistency("shotRate", "Possessions ending in a shot", rate((r) => r.shotRate.value)),
      consistency("goalRate", "Possessions ending in a goal", rate((r) => r.goalRate.value)),
      consistency(
        "finalThirdEntries",
        "Final-third entries per match",
        perMatch.map((r) => r.finalThirdEntries),
      ),
      consistency("sequences", "Possessions per match", perMatch.map((r) => r.total)),
    ],
    sequences: total,
    matches: perMatch.length,
    available: axes.some((a) => a.available),
    note: "These are positions on our own spectrum from our own tagged possessions — not a comparison against other teams, and not a claim about the opponent.",
  };
}
