// Derives individual passes out of Live Analysis build-up sequences.
// Pure functions — Live Analysis only, never match_events.

import {
  channelFromY,
  type LiveChannel,
  type LiveOutcome,
  type LivePeriod,
  type LiveSequenceRow,
} from "./taxonomy";

export type SequencePass = {
  sequenceId: string;
  order: number;
  passerId: string | null;
  receiverId: string | null;
  from: { x: number; y: number };
  to: { x: number; y: number };
  clockMs: number;
  channel: LiveChannel;
};

export type BuildUpSequence = {
  id: string;
  period: LivePeriod;
  minute: number;
  second: number;
  outcome: LiveOutcome | null;
  note: string | null;
  passes: SequencePass[];
  /** Ordered player ids of the route (passer chain + final receiver). */
  routeIds: (string | null)[];
  startChannel: LiveChannel | null;
  endChannel: LiveChannel | null;
  end: { x: number; y: number } | null;
};

/**
 * A step is a full pass when it carries an end point; legacy steps only carry
 * the player's location, so we chain step i → step i+1 to rebuild the route.
 */
export function passesOfSequence(seq: LiveSequenceRow): SequencePass[] {
  const steps = seq.steps.slice().sort((a, b) => a.sequence_index - b.sequence_index);
  const out: SequencePass[] = [];
  for (let i = 0; i < steps.length; i++) {
    const s = steps[i]!;
    const hasEnd = s.x_end != null && s.y_end != null;
    if (hasEnd) {
      out.push({
        sequenceId: seq.id,
        order: out.length,
        passerId: s.player_id,
        receiverId: s.receiver_player_id ?? null,
        from: { x: s.x, y: s.y },
        to: { x: s.x_end as number, y: s.y_end as number },
        clockMs: s.clock_ms,
        channel: channelFromY(s.y),
      });
    } else {
      const next = steps[i + 1];
      if (!next) continue;
      out.push({
        sequenceId: seq.id,
        order: out.length,
        passerId: s.player_id,
        receiverId: next.player_id,
        from: { x: s.x, y: s.y },
        to: { x: next.x, y: next.y },
        clockMs: s.clock_ms,
        channel: channelFromY(s.y),
      });
    }
  }
  return out;
}

export function toBuildUpSequence(seq: LiveSequenceRow): BuildUpSequence {
  const passes = passesOfSequence(seq);
  const routeIds =
    passes.length > 0
      ? [...passes.map((p) => p.passerId), passes[passes.length - 1]!.receiverId]
      : [];
  const first = passes[0] ?? null;
  const last = passes[passes.length - 1] ?? null;
  return {
    id: seq.id,
    period: seq.period,
    minute: seq.minute,
    second: seq.second,
    outcome: seq.outcome,
    note: seq.note,
    passes,
    routeIds,
    startChannel: first ? channelFromY(first.from.y) : null,
    endChannel: last ? channelFromY(last.to.y) : seq.channel,
    end: last ? last.to : null,
  };
}

export const SUCCESS_SEQUENCE_OUTCOMES: LiveOutcome[] = [
  "progressed_zone_2",
  "progression",
  "final_third_entry",
  "box_entry",
  "chance",
  "shot",
  "goal",
];

export function isSuccessfulSequence(o: LiveOutcome | null): boolean {
  return !!o && SUCCESS_SEQUENCE_OUTCOMES.includes(o);
}
