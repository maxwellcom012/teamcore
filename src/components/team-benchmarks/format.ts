// Presentation-only helpers for the Squad Benchmarks page. No calculations.

import { percentileBand, type BenchmarkValue } from "@/lib/team-benchmarks";

export const SECTION_COLOR: Record<string, string> = {
  passing: "var(--cat-creation)",
  attacking: "var(--cat-attacking)",
  defensive: "var(--cat-defensive)",
  duels: "var(--cat-defensive)",
  security: "var(--cat-other)",
  participation: "var(--cat-participation)",
  other: "var(--cat-other)",
};

export function sectionColor(section: string | undefined) {
  return SECTION_COLOR[section ?? "other"] ?? SECTION_COLOR.other;
}

export const BAND_CLASS: Record<string, string> = {
  elite: "bg-emerald-500",
  above: "bg-teal-500",
  average: "bg-amber-500",
  below: "bg-orange-500",
  low: "bg-rose-500",
};

export const BAND_TEXT_CLASS: Record<string, string> = {
  elite: "text-emerald-500",
  above: "text-teal-500",
  average: "text-amber-500",
  below: "text-orange-500",
  low: "text-rose-500",
};

export function formatValue(value: number | null, kind: string, unit?: string) {
  if (value == null || !Number.isFinite(value)) return "Not tagged";
  if (kind === "percent" || unit === "%") return `${value.toFixed(0)}%`;
  return value.toFixed(value < 10 ? 2 : 1);
}

/** Percent metrics show the ratio itself; counting metrics show the per-90 figure. */
export function formatBenchmarkValue(value: BenchmarkValue | undefined) {
  if (!value) return "Not tagged";
  const displayed = value.kind === "count" ? value.value : value.raw;
  return formatValue(displayed, value.kind, value.unit);
}

/**
 * Coach view figure: the real total for counting metrics (4 goals, not 0.62 per
 * 90) and the ordinary percentage for ratio metrics. Null when nothing is tagged.
 */
export function coachNumber(value: BenchmarkValue | undefined): number | null {
  if (!value) return null;
  const shown = value.raw;
  return shown != null && Number.isFinite(shown) ? shown : null;
}

/** Readable text for the coach figure: "4", "84%", "1.9". */
export function coachText(value: BenchmarkValue | undefined): string {
  const number = coachNumber(value);
  if (number == null) return "Not recorded";
  if (value?.kind === "percent" || value?.unit === "%") return `${Math.round(number)}%`;
  if (value?.kind === "count") return Number.isInteger(number) ? String(number) : number.toFixed(1);
  return number.toFixed(number < 10 ? 2 : 1);
}

/** "1st of 5" style placing — a coach-readable stand-in for a percentile. */
export function placingText(rank: number | null, total: number): string | null {
  if (rank == null || total <= 1) return null;
  const suffix = rank % 10 === 1 && rank !== 11 ? "st" : rank % 10 === 2 && rank !== 12 ? "nd" : rank % 10 === 3 && rank !== 13 ? "rd" : "th";
  return `${rank}${suffix} of ${total}`;
}

export function bandOf(percentile: number | null | undefined) {
  return percentileBand(percentile);
}

export function percentileSentence(
  metricLabel: string,
  value: BenchmarkValue | undefined,
  groupLabel: string,
  cohortSize: number,
) {
  if (!value) return `${metricLabel}: not tagged`;
  const shown = formatBenchmarkValue(value);
  const suffix = value.kind === "count" ? " per 90" : "";
  const sample = value.lowSample ? " Low sample — read with care." : "";
  if (value.percentile == null) {
    return `${metricLabel}: ${shown}${suffix} — no comparison group available.${sample}`;
  }
  const band = bandOf(value.percentile);
  return `${metricLabel}: ${shown}${suffix} — better than ${Math.round(value.percentile)}% of ${groupLabel.toLowerCase()} in this group (${cohortSize} players). ${band?.label ?? ""}${sample}`.trim();
}
