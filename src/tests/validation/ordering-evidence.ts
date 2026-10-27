// Validation-only: never imported by application code. No incident is inferred
// from player identity, recording timestamps, or a same-second clock bucket.
import type { SequenceInputEvent } from "@/lib/sequences/sequence-types";
import { endReasonFor, isOwnOnBallAction, isRegainEvent } from "@/lib/sequences/sequence-semantics";

export const FOLLOW_UP_TYPES = new Set(["turnover_lost", "foul_committed", "offside", "corner_conceded"]);
export type EvidenceVerdict = "explicit_link" | "separate" | "uncertain";
export interface PairEvidence {
  verdict: EvidenceVerdict;
  chronology: "video" | "clock" | "uncertain";
  reason: string;
}
const finite = (n: unknown): n is number => typeof n === "number" && Number.isFinite(n);

export function evaluatePair(action: SequenceInputEvent, tag: SequenceInputEvent, between: readonly SequenceInputEvent[] = []): PairEvidence {
  const uncertain = (reason: string): PairEvidence => ({ verdict: "uncertain", chronology: "uncertain", reason });
  if (action.match_id !== tag.match_id || action.period !== tag.period || action.side === "opponent" || tag.side === "opponent") {
    return { verdict: "separate", chronology: "uncertain", reason: "Different match/period/side" };
  }
  if (between.some(e => isRegainEvent(e) || isOwnOnBallAction(e))) {
    return { verdict: "separate", chronology: "uncertain", reason: "An evidenced regain or intervening on-ball event separates the pair" };
  }
  if (endReasonFor(action) !== "unsuccessful_action" || !FOLLOW_UP_TYPES.has(tag.event_type ?? "")) return uncertain("Not a failed-action/follow-up candidate");
  let chronology: PairEvidence["chronology"] = "uncertain";
  if (finite(action.video_start_ms) && finite(tag.video_start_ms)) {
    if (!action.video_source_id || action.video_source_id !== tag.video_source_id) return uncertain("Video values do not establish a common source/time base");
    if (tag.video_start_ms < action.video_start_ms) return uncertain("Video contradicts action-before-tag hypothesis");
    if (tag.video_start_ms > action.video_start_ms) chronology = "video";
    if (finite(action.clock_ms) && finite(tag.clock_ms) && tag.clock_ms < action.clock_ms) return uncertain("Video and clock ordering conflict");
    if (finite(action.minute) && finite(tag.minute) && (tag.minute * 60 + (tag.second ?? 0)) < (action.minute * 60 + (action.second ?? 0))) return uncertain("Video and coarse clock ordering conflict");
  } else if (finite(action.video_start_ms) !== finite(tag.video_start_ms)) {
    return uncertain("Only one event has video timing; cannot compare time bases");
  } else if (finite(action.clock_ms) && finite(tag.clock_ms)) {
    if (tag.clock_ms < action.clock_ms) return uncertain("Clock contradicts action-before-tag hypothesis");
    if (tag.clock_ms > action.clock_ms) chronology = "clock";
  }
  if (tag.parent_event_id === action.id) return { verdict: "explicit_link", chronology, reason: "Explicit parent-event link; order may still be uncertain" };
  return { verdict: "uncertain", chronology, reason: "Timing can order records but does not prove one incident; player identity and recording timestamps are insufficient" };
}

export function failedAction(e: SequenceInputEvent): boolean {
  return e.side !== "opponent" && endReasonFor(e) === "unsuccessful_action";
}

/** Deliberately forced counterfactual, not a proposed safe production sorter.
 * Reorders whole tied groups with a fixed key, not a pair-dependent comparator.
 * Preserves the canonical order outside eligible tied groups; never uses
 * synthetic times. ALL moved pairs remain uncertain without incident evidence.
 */
export function hypothesisOrder(canonical: readonly SequenceInputEvent[], differentPlayers = false): SequenceInputEvent[] {
  const result = [...canonical];
  const groups = new Map<string, number[]>();
  canonical.forEach((e, i) => {
    if (!finite(e.minute) || !finite(e.second)) return;
    const key = `${e.match_id}|${e.period}|${e.minute}|${e.second}`;
    const indices = groups.get(key) ?? [];
    indices.push(i);
    groups.set(key, indices);
  });
  for (const indices of groups.values()) {
    const rows = indices.map(i => canonical[i]).filter((e): e is SequenceInputEvent => Boolean(e));
    if (rows.some(e => finite(e.video_start_ms) || finite(e.clock_ms))) {
      // Only exactly tied values on an identified common video source qualify.
      const first = rows[0];
      if (!first?.video_source_id || !finite(first.video_start_ms) || rows.some(e => e.video_source_id !== first.video_source_id || e.video_start_ms !== first.video_start_ms)) continue;
    }
    const actions = rows.filter(failedAction);
    if (!actions.length || rows.some(e => isRegainEvent(e))) continue;
    const tags = rows.filter(e => e.side !== "opponent" && FOLLOW_UP_TYPES.has(e.event_type ?? "") && actions.some(a => differentPlayers || !e.player_id || e.player_id === a.player_id));
    if (!tags.length) continue;
    const tagIds = new Set(tags.map(e => e.id));
    const ranked = [...rows.filter(e => !tagIds.has(e.id)), ...rows.filter(e => tagIds.has(e.id))];
    indices.forEach((i, j) => { const e = ranked[j]; if (e) result[i] = e; });
  }
  return result;
}