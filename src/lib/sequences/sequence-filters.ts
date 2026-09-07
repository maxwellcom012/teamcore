// One reusable sequence filter model, shared by Match Visualization, Team
// Profile, Player Profile, sequence maps, playlists and reports. No surface
// may re-implement sequence selection.

import type { MatchSequence, SequenceFilter } from "./sequence-types";
import { REGAIN_START_TYPES, RESTART_START_TYPES } from "./sequence-semantics";

const REGAIN_REASONS = new Set<string>([...REGAIN_START_TYPES, "tackle_won"]);
const RESTART_REASONS = new Set<string>(RESTART_START_TYPES);

export const EMPTY_SEQUENCE_FILTER: SequenceFilter = {};

function matchesPlayer(s: MatchSequence, f: SequenceFilter): boolean {
  if (!f.playerIds || f.playerIds.length === 0) return true;
  const ids = new Set(f.playerIds);
  switch (f.playerInvolvement ?? "any") {
    case "starter":
      return s.players_involved.length > 0 && ids.has(s.players_involved[0]!);
    case "finisher":
      return (
        s.players_involved.length > 0 &&
        ids.has(s.players_involved[s.players_involved.length - 1]!)
      );
    default:
      return s.players_involved.some((p) => ids.has(p));
  }
}

export function matchesSequenceFilter(s: MatchSequence, f: SequenceFilter): boolean {
  if (f.matchIds?.length && !(s.match_id && f.matchIds.includes(s.match_id))) return false;
  if (f.periods?.length && !f.periods.includes(s.period)) return false;
  if (f.startThirds?.length && !(s.metrics.startThird && f.startThirds.includes(s.metrics.startThird)))
    return false;
  if (f.startReasons?.length && !f.startReasons.includes(s.start_reason)) return false;
  if (f.endReasons?.length && !f.endReasons.includes(s.end_reason)) return false;
  if (f.types?.length && !f.types.includes(s.sequence_type)) return false;
  if (f.outcomes?.length && !f.outcomes.includes(s.outcome)) return false;
  if (f.finalThirdEntry !== undefined && s.metrics.finalThirdEntry !== f.finalThirdEntry) return false;
  if (f.boxEntry !== undefined && s.metrics.boxEntry !== f.boxEntry) return false;
  if (f.withShot !== undefined && s.metrics.shots > 0 !== f.withShot) return false;
  if (f.withGoal !== undefined && s.metrics.goals > 0 !== f.withGoal) return false;
  if (!matchesPlayer(s, f)) return false;
  if (f.restartOnly && !RESTART_REASONS.has(s.start_reason)) return false;
  if (f.regainOnly && !REGAIN_REASONS.has(s.start_reason)) return false;
  if (f.videoAvailable !== undefined) {
    const available = s.video.status === "available";
    if (available !== f.videoAvailable) return false;
  }
  if (f.confidences?.length && !f.confidences.includes(s.confidence.level)) return false;
  if (f.minEvents != null && s.event_count < f.minEvents) return false;
  return true;
}

export function filterSequences(
  sequences: readonly MatchSequence[],
  filter: SequenceFilter = EMPTY_SEQUENCE_FILTER,
): MatchSequence[] {
  return sequences.filter((s) => matchesSequenceFilter(s, filter));
}

export interface SequenceSummary {
  total: number;
  byType: Record<string, number>;
  byOutcome: Record<string, number>;
  byConfidence: Record<string, number>;
  withSpatialData: number;
  withReliableVideo: number;
  ambiguous: number;
  withReliableTiming: number;
}

export function summarizeSequences(sequences: readonly MatchSequence[]): SequenceSummary {
  const summary: SequenceSummary = {
    total: sequences.length,
    byType: {},
    byOutcome: {},
    byConfidence: {},
    withSpatialData: 0,
    withReliableVideo: 0,
    ambiguous: 0,
    withReliableTiming: 0,
  };
  for (const s of sequences) {
    summary.byType[s.sequence_type] = (summary.byType[s.sequence_type] ?? 0) + 1;
    summary.byOutcome[s.outcome] = (summary.byOutcome[s.outcome] ?? 0) + 1;
    summary.byConfidence[s.confidence.level] = (summary.byConfidence[s.confidence.level] ?? 0) + 1;
    if (s.metrics.startPoint && !s.metrics.missingSpatialData) summary.withSpatialData++;
    if (s.video.status === "available") summary.withReliableVideo++;
    if (s.transition_status === "ambiguous") summary.ambiguous++;
    if (s.metrics.timingReliable) summary.withReliableTiming++;
  }
  return summary;
}
