// AI Analyst match inclusion — pure, read-only rules. Never mutates or
// reclassifies stored matches; manual exclusions live only in the filter.

export interface InclusionMatch {
  id: string;
  status: string | null;
  match_type?: string | null;
  competition?: string | null;
}

export interface InclusionFilter {
  includeFriendlies: boolean; // default true
  includeTraining: boolean; // default false
  manualExcluded: readonly string[];
}

export const DEFAULT_INCLUSION: InclusionFilter = {
  includeFriendlies: true,
  includeTraining: false,
  manualExcluded: [],
};

export type InclusionReason = "included" | "unfinished" | "training" | "friendly" | "manual";

const kind = (m: InclusionMatch) => (m.match_type ?? m.competition ?? "").toLowerCase();

export function inclusionReason(m: InclusionMatch, f: InclusionFilter): InclusionReason {
  if (m.status !== "completed") return "unfinished";
  if (kind(m) === "training" && !f.includeTraining) return "training";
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
    excluded: { unfinished: [], training: [], friendly: [], manual: [] },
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
