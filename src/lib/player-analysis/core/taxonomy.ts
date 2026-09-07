// Player Analysis — outcome taxonomy completeness gate.
//
// A percentage is only trustworthy when the TAGGING SYSTEM records the family's
// failure outcomes. This module answers exactly one question, per event family,
// across the whole filtered dataset (never per player):
//
//   Does this dataset record successful AND unsuccessful outcomes for the
//   family, and are most of its attempts outcome-tagged at all?
//
// Consequences of that rule:
//   * A player with 40 passes, 40 successful, 0 unsuccessful keeps a genuine
//     100% — his own zero is a result, not a data problem.
//   * Ground duels tagged 17 successful / 0 unsuccessful across the ENTIRE
//     dataset mark duel-based percentages `unreliable`, because the taxonomy
//     itself clearly never records lost ground duels.
//
// Thresholds are documented constants, never AI-derived.

import {
  isFailureOutcome,
  isSuccessOutcome,
} from "@/lib/matches/outcome-classification";
import type { AnalysisEvent, MetricReliability } from "./types";

/** Attempts a family (or subtype) needs before the gate judges it at all. */
export const FAMILY_MIN_ATTEMPTS = 8;
/** Max share of family attempts allowed to carry no successful/unsuccessful. */
export const MAX_UNTAGGED_SHARE = 0.4;

interface FamilySpec {
  types: string[];
  /**
   * `outcome` families must record failures. `share` families (shots) derive a
   * ratio from counts, so a neutral "goal" row is legitimate and only the
   * untagged-share check applies.
   */
  mode: "outcome" | "share";
  /**
   * Check every subtype separately. Used where one subtype can be tagged
   * one-sidedly while the family total looks healthy (ground vs aerial duels).
   * Families whose subtypes are deliberately success-only (a "key pass" is by
   * definition a completed pass) are judged on the family aggregate instead.
   */
  perSubtype?: boolean;
}

/** Event types that make up each ratio family. */
export const FAMILY_SPECS: Record<string, FamilySpec> = {
  pass: {
    types: ["pass", "pass_key", "cross", "through_ball", "long_ball"],
    mode: "outcome",
  },
  cross: { types: ["cross"], mode: "outcome" },
  long_ball: { types: ["long_ball"], mode: "outcome" },
  dribble: { types: ["dribble"], mode: "outcome" },
  tackle: { types: ["tackle"], mode: "outcome" },
  duel: { types: ["duel", "aerial_duel"], mode: "outcome", perSubtype: true },
  aerial_duel: { types: ["aerial_duel"], mode: "outcome" },
  shot: { types: ["shot", "goal", "penalty"], mode: "share" },
};

export interface SubtypeStats {
  attempts: number;
  successful: number;
  unsuccessful: number;
  untagged: number;
}

export interface FamilyReport {
  family: string;
  reliability: MetricReliability;
  /** Why the family is not reliable, for tooltips and dev warnings. */
  reason?: string;
  attempts: number;
  subtypes: Record<string, SubtypeStats>;
}

const emptyStats = (): SubtypeStats => ({
  attempts: 0,
  successful: 0,
  unsuccessful: 0,
  untagged: 0,
});

/** Build one report per family from every own-team player event in scope. */
export function buildTaxonomyReports(events: AnalysisEvent[]): Record<string, FamilyReport> {
  const out: Record<string, FamilyReport> = {};

  for (const [family, spec] of Object.entries(FAMILY_SPECS)) {
    const typeSet = new Set(spec.types);
    const subtypes: Record<string, SubtypeStats> = {};
    for (const t of spec.types) subtypes[t] = emptyStats();

    let attempts = 0;
    let successful = 0;
    let unsuccessful = 0;
    let untagged = 0;
    for (const e of events) {
      if (!typeSet.has(e.event_type)) continue;
      const s = subtypes[e.event_type]!;
      attempts++;
      s.attempts++;
      if (isSuccessOutcome(e)) {
        s.successful++;
        successful++;
      } else if (isFailureOutcome(e)) {
        s.unsuccessful++;
        unsuccessful++;
      } else {
        s.untagged++;
        untagged++;
      }
    }
    void successful;

    if (attempts === 0) {
      out[family] = {
        family,
        reliability: "unavailable",
        reason: "no attempts recorded in this dataset",
        attempts,
        subtypes,
      };
      continue;
    }

    let reliability: MetricReliability = "reliable";
    let reason: string | undefined;

    if (attempts >= FAMILY_MIN_ATTEMPTS && untagged / attempts > MAX_UNTAGGED_SHARE) {
      reliability = "unreliable";
      reason = `${Math.round((untagged / attempts) * 100)}% of ${family} events carry no tagged outcome`;
    }

    if (spec.mode === "outcome" && reliability === "reliable") {
      if (spec.perSubtype) {
        for (const [type, s] of Object.entries(subtypes)) {
          if (s.attempts >= FAMILY_MIN_ATTEMPTS && s.unsuccessful === 0) {
            reliability = "unreliable";
            reason = `no unsuccessful "${type}" outcomes exist anywhere in this dataset — outcome tagging for it is incomplete`;
            break;
          }
        }
      } else if (attempts >= FAMILY_MIN_ATTEMPTS && unsuccessful === 0) {
        reliability = "unreliable";
        reason = `no unsuccessful ${family} outcomes exist anywhere in this dataset — outcome tagging for it is incomplete`;
      }
    }

    out[family] = { family, reliability, reason, attempts, subtypes };
  }

  return out;
}
