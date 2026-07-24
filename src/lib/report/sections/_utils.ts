// Internal helpers shared across report section files. Not exported from
// the package. Pure functions only — no math, no football logic.

import type { ReportContext } from "../core/report-context";

export function pickInsight(ctx: ReportContext, id: string) {
  return ctx.getInsight(id);
}

export function pickFinding(ctx: ReportContext, id: string) {
  return ctx.getFinding(id);
}

export function pickProfile(ctx: ReportContext, id: string) {
  return ctx.getProfile(id);
}

export function keepDefined<T>(items: Array<T | undefined | null>): T[] {
  return items.filter((x): x is T => x != null);
}

export function unique(items: string[]): string[] {
  return Array.from(new Set(items.filter((x) => typeof x === "string" && x.length > 0)));
}
