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

/** Formatted value + unit suffix for a metric under the active mode. */
export function displayText(v: MetricValue | undefined, mode: DisplayMode): string {
  if (!v) return "—";
  if (v.kind === "percent") return v.raw == null ? "—" : `${fmt(v.raw, 1)}%`;
  if (v.kind === "value") return v.raw == null ? "—" : fmt(v.raw, v.unit === "min" ? 0 : 1);
  const value = displayValue(v, mode);
  if (value == null) return "—";
  return mode === "per90" ? fmt(value, 2) : fmtInt(value);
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
