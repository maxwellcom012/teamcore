// Own-Team Sequence reconstruction — the single deterministic state machine.
//
//   NO_POSSESSION → POSSESSION_ESTABLISHED → SEQUENCE_ACTIVE → TERMINATED
//
// Guarantees:
//   * historical events are read-only; nothing is migrated or re-tagged;
//   * a sequence never crosses a period boundary (or half-time);
//   * a restart by our team is a restart, not a turnover;
//   * duels, clearances and blocks never change possession;
//   * every sequence records an explicit termination reason.

import type { PeriodOrientationConfig } from "@/lib/pitch-orientation";
import { calculateSequenceMetrics } from "./sequence-metrics";
import { calculateSequenceOutcome } from "./sequence-outcome";
import { calculateFastAttack, classifySequence } from "./sequence-classification";
import { calculateSequenceConfidence } from "./sequence-confidence";
import { resolveSequenceVideoWindow } from "./sequence-video";
import { orderSequenceEvents } from "./sequence-ordering";
import { orderSupportsTiming, resolveSequenceOrder } from "./sequence-order";
import { possessionGap, receiverBreaksContinuity } from "./sequence-continuity";
import {
  endReasonFor,
  isNonBoundaryEvent,
  isOwnOnBallAction,
  isOwnSide,
  isRegainEvent,
  isRestartEvent,
  requiresFollowUp,
  startReasonFor,
} from "./sequence-semantics";
import type {
  MatchSequence,
  ReconstructSequencesInput,
  SequenceEndReason,
  SequenceInputEvent,
  SequenceReconstructionResult,
  SequenceStartReason,
  SequenceTransitionStatus,
} from "./sequence-types";

interface OpenSequence {
  events: SequenceInputEvent[];
  startReason: SequenceStartReason;
}

export function reconstructSequences(
  input: ReconstructSequencesInput,
): SequenceReconstructionResult {
  const ownSide = input.ownSide ?? "own";
  const ordered = orderSequenceEvents(input.events).filter((e) => isOwnSide(e, ownSide));
  const ignoredEventIds: string[] = [];
  const sequences: MatchSequence[] = [];
  const perMatchIndex = new Map<string, number>();

  let open: OpenSequence | null = null;
  let currentKey: string | null = null;

  const finish = (endReason: SequenceEndReason, transition: SequenceTransitionStatus) => {
    if (!open || open.events.length === 0) {
      open = null;
      return;
    }
    const events = open.events;
    const firstEvent = events[0]!;
    const lastEvent = events[events.length - 1]!;
    const matchId = firstEvent.match_id ?? null;
    const key = matchId ?? "unknown";
    const index = (perMatchIndex.get(key) ?? 0) + 1;
    perMatchIndex.set(key, index);

    const order = resolveSequenceOrder(events);
    const rawMetrics = calculateSequenceMetrics(events, input.orientation);
    // Timing-dependent numbers are withheld unless the ORDER itself is
    // trustworthy: a coarse or tag-order sequence has no honest duration.
    const timingReliable = rawMetrics.timingReliable && orderSupportsTiming(order.confidence);
    const metrics = {
      ...rawMetrics,
      timingReliable,
      durationSeconds: timingReliable ? rawMetrics.durationSeconds : null,
    };
    const video = resolveSequenceVideoWindow(events);
    const outcome = calculateSequenceOutcome(metrics, endReason);
    const sequence_type = classifySequence({ startReason: open.startReason, metrics });
    const confidence = calculateSequenceConfidence({
      startReason: open.startReason,
      transitionStatus: transition,
      metrics,
      video,
    });

    const players: string[] = [];
    for (const e of events) {
      if (e.player_id && !players.includes(e.player_id)) players.push(e.player_id);
    }

    sequences.push({
      sequence_id: `${key}:${firstEvent.period}:${firstEvent.id}`,
      match_id: matchId,
      period: firstEvent.period,
      index,
      start_event_id: firstEvent.id,
      end_event_id: lastEvent.id,
      start_time: { minute: firstEvent.minute ?? null, second: firstEvent.second ?? null },
      end_time: { minute: lastEvent.minute ?? null, second: lastEvent.second ?? null },
      start_reason: open.startReason,
      startKnown: open.startReason !== "unknown",
      end_reason: endReason,
      transition_status: transition,
      event_ids: events.map((e) => e.id),
      event_count: events.length,
      players_involved: players,
      sequence_type,
      outcome,
      metrics,
      video,
      confidence,
      order,
      fast_attack: calculateFastAttack(metrics),
    });
    open = null;
  };

  for (let i = 0; i < ordered.length; i++) {
    const e = ordered[i]!;
    const key = `${e.match_id ?? "unknown"}|${e.period}`;

    // Sequences never cross a match or a period / half-time boundary.
    if (currentKey !== null && key !== currentKey) finish("period_end", "clean");
    currentKey = key;

    const startReason = startReasonFor(e);
    const endReason = endReasonFor(e);

    // A possession cannot survive a PROVEN pause in the tagged timeline. The
    // gap is only trusted when both events carry video time or a clock in ms;
    // coarse minute/second data never breaks a sequence (it would invent one).
    if (open && open.events.length > 0) {
      const prev = open.events[open.events.length - 1]!;
      const gap = possessionGap(prev, e);
      if (gap.broken || receiverBreaksContinuity(prev, e, gap)) {
        finish("possession_gap", "clean");
      }
    }

    if (!open) {
      if (startReason) {
        // A save/claim only establishes possession when an own on-ball action
        // actually follows it inside the same period.
        if (requiresFollowUp(e)) {
          const next = ordered[i + 1];
          const followed =
            next != null &&
            (next.match_id ?? "unknown") === (e.match_id ?? "unknown") &&
            next.period === e.period &&
            isOwnOnBallAction(next);
          if (!followed) {
            ignoredEventIds.push(e.id);
            continue;
          }
        }
        open = { events: [e], startReason };
        if (endReason) finish(endReason, "clean");
        continue;
      }
      if (isOwnOnBallAction(e)) {
        // Play was already running when tagging captured this action.
        open = { events: [e], startReason: "unknown" };
        if (endReason) finish(endReason, "clean");
        continue;
      }
      ignoredEventIds.push(e.id);
      continue;
    }

    // Active sequence.
    if (endReason) {
      open.events.push(e);
      finish(endReason, "clean");
      continue;
    }

    if (startReason && !requiresFollowUp(e)) {
      // A new own restart or regain with no tagged loss before it. This is NOT
      // reported as a turnover.
      if (isRestartEvent(e)) finish("restart_by_us", "ambiguous");
      else if (isRegainEvent(e)) finish("ambiguous_transition", "ambiguous");
      else finish("ambiguous_transition", "ambiguous");
      open = { events: [e], startReason };
      continue;
    }

    // Continuations and in-possession events that are never boundaries.
    if (isOwnOnBallAction(e) || isNonBoundaryEvent(e) || startReason) {
      open.events.push(e);
      continue;
    }
    open.events.push(e);
  }

  if (open) finish("period_end", "clean");

  return { sequences, ignoredEventIds };
}
