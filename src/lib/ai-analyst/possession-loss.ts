// AI Analyst lost-possession counts. Uses exactly the Defending page's path
// (sequence engine → team transitions → defensive possession-loss), so the
// definition — including possessions ended by conceding a corner — cannot drift.
import { buildSequenceDataset } from "@/lib/sequences/sequence-dataset";
import { analyseTeamTransitions, type TransitionEvent } from "@/lib/team-transitions";
import { analyseDefensivePossessionLoss, type DefensiveLossAnalysis } from "@/lib/team-defending";
import type { TeamSequenceDataset } from "@/lib/team-sequences.functions";

export interface AnalystLossResult {
  matchIds: string[];
  /** Canonical lost possessions (Defending definition, incl. corner_conceded). */
  possessionsLost: number;
  /** Lost possessions followed by a tagged regain (Defending definition). */
  recoveries: number;
  /** Raw tagged `turnover_lost` events — a different metric, never compared. */
  turnoverTags: number;
  eventCount: number;
  analysis: DefensiveLossAnalysis;
}

export function computeAnalystLoss(
  dataset: TeamSequenceDataset,
  includedMatchIds: readonly string[],
): AnalystLossResult {
  const ids = new Set(includedMatchIds);
  const built = buildSequenceDataset(dataset as never);
  const sequences = built.sequences.filter((s) => s.match_id && ids.has(s.match_id));
  const raw = dataset.events.filter((e) => ids.has(e.match_id));
  const transitions = analyseTeamTransitions(sequences, raw as unknown as TransitionEvent[], ids.size);
  const analysis = analyseDefensivePossessionLoss(transitions.defensive.rows);
  return {
    matchIds: [...ids].sort(),
    possessionsLost: analysis.total,
    recoveries: transitions.defensive.rows.filter((r) => r.recovered).length,
    turnoverTags: raw.filter((e) => e.event_type === "turnover_lost").length,
    eventCount: raw.length,
    analysis,
  };
}
