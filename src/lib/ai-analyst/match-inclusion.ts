// AI Analyst match inclusion — pure, read-only rules. Never mutates or
// reclassifies stored matches; manual exclusions live only in the filter.

export interface InclusionMatch {
  id: string;
  status: string | null;
  competition_type?: string | null;
  deleted_at?: string | null;
  abandoned?: boolean | null;
}

export interface InclusionFilter {
  includeFriendlies: boolean; // default true
  manualExcluded: readonly string[];
}

export const DEFAULT_INCLUSION: InclusionFilter = {
  includeFriendlies: true,
  manualExcluded: [],
};

export type InclusionReason = "included" | "archived" | "unfinished" | "training" | "friendly" | "manual";

const kind = (m: InclusionMatch) => (m.competition_type ?? "").toLowerCase();

/** Training sessions are never analysed (no toggle). */
export const isTrainingSession = (m: InclusionMatch) => kind(m) === "training" || kind(m) === "training_match";

export function inclusionReason(m: InclusionMatch, f: InclusionFilter): InclusionReason {
  if (m.deleted_at) return "archived";
  if (m.status !== "completed" || m.abandoned) return "unfinished";
  if (isTrainingSession(m)) return "training";
  if (kind(m) === "friendly" && !f.includeFriendlies) return "friendly";
  if (f.manualExcluded.includes(m.id)) return "manual";
  return "included";
}

export interface InclusionSummary {
  included: string[];
  excluded: Record<Exclude<InclusionReason, "included">, string[]>;
  reasons: Record<string, InclusionReason>;
}

export function resolveInclusion(matches: readonly InclusionMatch[], f: InclusionFilter): InclusionSummary {
  const s: InclusionSummary = {
    included: [],
    excluded: { archived: [], unfinished: [], training: [], friendly: [], manual: [] },
    reasons: {},
  };
  for (const m of matches) {
    const r = inclusionReason(m, f);
    s.reasons[m.id] = r;
    if (r === "included") s.included.push(m.id);
    else s.excluded[r].push(m.id);
  }
  return s;
}

export type SampleLevel = "none" | "single" | "small" | "standard";

export interface SampleConfidence {
  level: SampleLevel;
  label: string | null;
  /** Always shown: the warning never claims certainty when absent. */
  caveat: string;
  lowEventCount: boolean;
}

export const MIN_EVENTS_FOR_METRIC = 10;

export function sampleConfidence(matches: number, events: number): SampleConfidence {
  const level: SampleLevel = matches === 0 ? "none" : matches === 1 ? "single" : matches < 5 ? "small" : "standard";
  const label =
    level === "none" ? "No matches included"
    : level === "single" ? "Single match — descriptive only"
    : level === "small" ? "Small sample — low confidence"
    : null;
  return {
    level,
    label,
    caveat: `${matches} matches · ${events} events. Patterns are descriptive and depend on tagging quality; no sample size proves a finding is reliable or recurring.`,
    lowEventCount: events < MIN_EVENTS_FOR_METRIC,
  };
}
