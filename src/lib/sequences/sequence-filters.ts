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
  if (f.minPasses != null && s.metrics.passes < f.minPasses) return false;
  if (f.videoStatuses?.length && !f.videoStatuses.includes(s.video.status)) return false;
  if (
    f.finalThirdChannels?.length &&
    !(s.metrics.finalThirdChannel && f.finalThirdChannels.includes(s.metrics.finalThirdChannel))
  )
    return false;
  if (f.boxChannels?.length && !(s.metrics.entryChannel && f.boxChannels.includes(s.metrics.entryChannel)))
    return false;
  return true;
}

export function filterSequences(
  sequences: readonly MatchSequence[],
  filter: SequenceFilter = EMPTY_SEQUENCE_FILTER,
): MatchSequence[] {
  return sequences.filter((s) => matchesSequenceFilter(s, filter));
}

export interface SequenceSummaryBucket {
  total: number;
  byType: Record<string, number>;
  byOutcome: Record<string, number>;
  byConfidence: Record<string, number>;
  /** How many sequences fall in each order-confidence class (Phase 7.6). */
  byOrderConfidence: Record<string, number>;
  withSpatialData: number;
  withReliableVideo: number;
  ambiguous: number;
  withReliableTiming: number;
}

/**
 * Three explicit buckets, never silently merged:
 * - `complete`: possession start is tagged and understood.
 * - `partial`: real tagged events, but the start of possession was not tagged
 *   ("partial possessions"). Kept, counted, never re-classified.
 * - `total`: complete + partial, for headline volume only.
 *
 * Start-based comparisons must read `complete`; volume totals may read `total`.
 */
export interface SequenceSummary extends SequenceSummaryBucket {
  complete: SequenceSummaryBucket;
  partial: SequenceSummaryBucket;
}

function emptyBucket(): SequenceSummaryBucket {
  return {
    total: 0,
    byType: {},
    byOutcome: {},
    byConfidence: {},
    byOrderConfidence: {},
    withSpatialData: 0,
    withReliableVideo: 0,
    ambiguous: 0,
    withReliableTiming: 0,
  };
}

function accumulate(bucket: SequenceSummaryBucket, s: MatchSequence): void {
  bucket.total++;
  bucket.byType[s.sequence_type] = (bucket.byType[s.sequence_type] ?? 0) + 1;
  bucket.byOutcome[s.outcome] = (bucket.byOutcome[s.outcome] ?? 0) + 1;
  bucket.byConfidence[s.confidence.level] = (bucket.byConfidence[s.confidence.level] ?? 0) + 1;
  bucket.byOrderConfidence[s.order.confidence] =
    (bucket.byOrderConfidence[s.order.confidence] ?? 0) + 1;
  if (s.metrics.startPoint && !s.metrics.missingSpatialData) bucket.withSpatialData++;
  if (s.video.status === "available") bucket.withReliableVideo++;
  if (s.transition_status === "ambiguous") bucket.ambiguous++;
  if (s.metrics.timingReliable) bucket.withReliableTiming++;
}

export function summarizeSequences(sequences: readonly MatchSequence[]): SequenceSummary {
  const complete = emptyBucket();
  const partial = emptyBucket();
  const totals = emptyBucket();
  for (const s of sequences) {
    accumulate(s.startKnown ? complete : partial, s);
    accumulate(totals, s);
  }
  return { ...totals, complete, partial };
}
