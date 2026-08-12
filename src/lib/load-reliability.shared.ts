/**
 * Training-load data reliability.
 *
 * Shared by the server (srpe.functions.ts) and the UI so the table badge and
 * the card banner can never disagree. Pure functions only — no imports.
 */

export type LoadDataQuality = {
  /** Days in the window where the player was present/late in a session. */
  expectedDays: number;
  /** Days in the window with at least one sRPE submission. */
  answeredDays: number;
  /** answeredDays / expectedDays, 0..1 (0 when nothing was expected). */
  compliance: number;
  /** Calendar days between first and last submission (inclusive). */
  spanDays: number;
  /** ISO weeks with >= 2 answered sessions. */
  weeksCovered: number;
};

export type LoadReliability = "ready" | "partial" | "insufficient";

export const LOAD_RELIABILITY_RULES = {
  ready: { spanDays: 21, weeksCovered: 3, compliance: 0.8 },
  partial: { spanDays: 14, compliance: 0.5 },
} as const;

export function classifyLoadData(q: LoadDataQuality): LoadReliability {
  const r = LOAD_RELIABILITY_RULES;
  if (
    q.spanDays >= r.ready.spanDays &&
    q.weeksCovered >= r.ready.weeksCovered &&
    q.compliance >= r.ready.compliance
  ) {
    return "ready";
  }
  if (q.spanDays >= r.partial.spanDays && q.compliance >= r.partial.compliance) return "partial";
  return "insufficient";
}

export const RELIABILITY_LABEL: Record<LoadReliability, string> = {
  ready: "Ready",
  partial: "Partial",
  insufficient: "Insufficient",
};

export const RELIABILITY_HINT: Record<LoadReliability, string> = {
  ready: "Enough history and answers — ACWR, Monotony and Strain can be trusted.",
  partial: "Trend is visible but the derived numbers are still moving.",
  insufficient: "Not enough answered days yet — don't read the derived numbers.",
};

/** Human sentence describing what is still missing to reach "Ready". */
export function reliabilityGap(q: LoadDataQuality): string | null {
  const r = LOAD_RELIABILITY_RULES.ready;
  const parts: string[] = [];
  if (q.spanDays < r.spanDays) parts.push(`${r.spanDays - q.spanDays} more days of history`);
  if (q.weeksCovered < r.weeksCovered) {
    parts.push(`${r.weeksCovered - q.weeksCovered} more week(s) with 2+ answers`);
  }
  if (q.compliance < r.compliance) {
    parts.push(`answer rate at ${Math.round(r.compliance * 100)}% (now ${compliancePct(q)})`);
  }
  return parts.length > 0 ? parts.join(", ") : null;
}

export function compliancePct(q: LoadDataQuality): string {
  if (q.expectedDays === 0) return "—";
  return `${Math.round(q.compliance * 100)}%`;
}

export function reliabilityBadgeClass(r: LoadReliability): string {
  if (r === "ready") {
    return "bg-emerald-500/15 text-emerald-600 border border-emerald-500/30";
  }
  if (r === "partial") return "bg-amber-500/15 text-amber-600 border border-amber-500/30";
  return "bg-muted text-muted-foreground border border-border";
}
