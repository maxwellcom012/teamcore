// AI Analyst lost-ball counts. Consumes the canonical sequence engine and the
// same Defending transition rows — never redefines a possession loss.
import { buildSequenceDataset } from "@/lib/sequences/sequence-dataset";
import { analysePossessionLoss } from "@/lib/team-possession-loss";
import { analyseTeamTransitions, type TransitionEvent } from "@/lib/team-transitions";
import { analyseDefensivePossessionLoss } from "@/lib/team-defending";
import type { TeamSequenceDataset } from "@/lib/team-sequences.functions";

export interface AnalystLossCounts {
  matchIds: string[];
  /** Canonical: one per own possession ended by an opponent gain. */
  possessionsLost: number;
  /** Same figure through the Defending page's path (must equal). */
  defendingPossessionsLost: number;
  /** Raw tagged `turnover_lost` events — a different definition. */
  turnoverTags: number;
}

export function computeAnalystLossCounts(
  dataset: TeamSequenceDataset,
  includedMatchIds: readonly string[],
): AnalystLossCounts {
  const ids = new Set(includedMatchIds);
  const scoped: TeamSequenceDataset = {
    matches: dataset.matches.filter((m) => ids.has(m.id)),
    events: dataset.events.filter((e) => ids.has(e.match_id)),
  };
  const built = buildSequenceDataset(scoped as never);
  const eventsByMatch = new Map<string, typeof scoped.events>();
  for (const e of scoped.events) {
    const rows = eventsByMatch.get(e.match_id) ?? [];
    rows.push(e);
    eventsByMatch.set(e.match_id, rows);
  }
  const canonical = analysePossessionLoss({
    sequences: built.sequences,
    eventsByMatch: eventsByMatch as never,
    orientationByMatch: new Map([...built.orientationByMatch].map(([id, o]) => [id, o.config])),
  });
  const transitions = analyseTeamTransitions(
    built.sequences,
    scoped.events as unknown as TransitionEvent[],
    scoped.matches.length,
  );
  const defending = analyseDefensivePossessionLoss(transitions.defensive.rows);
  return {
    matchIds: [...ids].sort(),
    possessionsLost: canonical.losses,
    defendingPossessionsLost: defending.total,
    turnoverTags: scoped.events.filter((e) => e.event_type === "turnover_lost").length,
  };
}
