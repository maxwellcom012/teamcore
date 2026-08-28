// Display formatting for Player Analysis metric values. Presentation only —
// never changes the underlying numbers.

import type { MetricValue } from "@/lib/player-analysis";

export type DisplayMode = "per90" | "total";

export function fmt(n: number | null | undefined, digits = 1): string {
  if (n == null || !Number.isFinite(n)) return "—";
  return n.toLocaleString(undefined, {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
}

export function fmtInt(n: number | null | undefined): string {
  if (n == null || !Number.isFinite(n)) return "—";
  return Math.round(n).toLocaleString();
}

/** The value shown for a metric under the active display mode. */
export function displayValue(v: MetricValue | undefined, mode: DisplayMode): number | null {
  if (!v) return null;
  if (v.kind === "count") return mode === "per90" ? v.per90 : v.raw;
  return v.raw;
}

/**
 * Formatted value + unit suffix for a metric under the active mode.
 *
 * Percentages whose event family is not reliably outcome-tagged render as "—":
 * showing 100% from a dataset that never records failures would be misleading.
 * A player's own zero failures is NOT such a case — see core/taxonomy.ts.
 */
export function displayText(v: MetricValue | undefined, mode: DisplayMode): string {
  if (!v) return "—";
  if (v.kind === "percent") {
    if (v.reliability === "unreliable" || v.raw == null) return "—";
    return `${fmt(v.raw, 1)}%${v.lowSample ? "*" : ""}`;
  }
  if (v.kind === "value") return v.raw == null ? "—" : fmt(v.raw, v.unit === "min" ? 0 : 1);
  const value = displayValue(v, mode);
  if (value == null) return "—";
  return mode === "per90" ? fmt(value, 2) : fmtInt(value);
}

/** Hover/aria hint explaining attempts and any reliability caveat. */
export function reliabilityHint(v: MetricValue | undefined): string | undefined {
  if (!v || v.kind !== "percent" || !v.attempts) return undefined;
  const a = v.attempts;
  const base = `${a.successful} of ${a.decided} decided attempts (${a.attempts} total${
    a.untagged > 0 ? `, ${a.untagged} untagged` : ""
  })`;
  if (v.reliability === "unreliable") {
    return `${base} — hidden because outcome tagging for this event family is incomplete across the dataset.`;
  }
  if (v.reliability === "unavailable") return "No attempts recorded in this scope.";
  if (v.lowSample) return `${base} — low sample, interpret with care.`;
  return base;
}


/** Label suffix used in comparison headers and radar tooltips. */
export function modeLabel(v: MetricValue | undefined, mode: DisplayMode): string {
  if (!v) return "";
  if (v.kind === "count") return mode === "per90" ? "/ 90" : "total";
  if (v.kind === "percent") return "%";
  return v.unit ?? "";
}

export function signed(n: number | null, digits = 2): string {
  if (n == null || !Number.isFinite(n)) return "—";
  const s = n > 0 ? "+" : "";
  return `${s}${fmt(n, digits)}`;
}
