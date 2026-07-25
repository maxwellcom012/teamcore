// Possession-level football context. Aggregates per-event contexts inside
// a possession into a single summary consumed by higher-level analytics
// (Field Tilt, Progression Efficiency, Build-Up Success, xT deltas, etc.).
//
// Pure derivation. Never mutates input.

import type { EventContext } from "./event-context";
import type { PitchThird } from "@/lib/pitch-orientation";

export type PossessionOutcome =
  | "shot"
  | "goal"
  | "final_third"
  | "penalty_area"
  | "turnover"
  | "unknown";

export interface PossessionContext {
  possessionId: string;
  eventCount: number;

  startThird: PitchThird | null;
  endThird: PitchThird | null;

  reachedFinalThird: boolean;
  reachedPenaltyArea: boolean;

  forwardEvents: number;
  backwardEvents: number;
  lateralEvents: number;

  progressiveEvents: number;
  totalDistanceGain: number; // sum of signed progress toward opp goal

  passCount: number;
  events: EventContext[]; // ordered as given
}

export interface PossessionEventLike {
  event_type?: string;
  outcome?: string;
}

// Build a summary for one possession from its ordered event contexts.
export function buildPossessionContext(
  possessionId: string,
  contexts: EventContext[],
  events?: PossessionEventLike[],
): PossessionContext {
  const first = contexts[0];
  const last = contexts[contexts.length - 1];

  let forward = 0,
    backward = 0,
    lateral = 0,
    progressive = 0,
    gain = 0,
    passes = 0;
  let reachedFT = false,
    reachedPA = false;

  for (let i = 0; i < contexts.length; i++) {
    const c = contexts[i];
    if (c.playDirection === "forward") forward++;
    else if (c.playDirection === "backward") backward++;
    else if (c.playDirection === "lateral") lateral++;
    if (c.isProgressive) progressive++;
    if (c.distanceGain != null) gain += c.distanceGain;
    if (c.endThird === "attacking" || c.enteredFinalThird) reachedFT = true;
    if (c.inOpponentBoxEnd || c.enteredPenaltyArea) reachedPA = true;

    const type = events?.[i]?.event_type;
    if (type && type.startsWith("pass")) passes++;
  }

  return {
    possessionId,
    eventCount: contexts.length,
    startThird: first?.startThird ?? null,
    endThird: last?.endThird ?? last?.startThird ?? null,
    reachedFinalThird: reachedFT,
    reachedPenaltyArea: reachedPA,
    forwardEvents: forward,
    backwardEvents: backward,
    lateralEvents: lateral,
    progressiveEvents: progressive,
    totalDistanceGain: gain,
    passCount: passes,
    events: contexts,
  };
}

export function buildPossessionContexts(
  byPossession: Map<string, EventContext[]>,
  eventsByPossession?: Map<string, PossessionEventLike[]>,
): PossessionContext[] {
  const out: PossessionContext[] = [];
  for (const [pid, ctxs] of byPossession) {
    out.push(buildPossessionContext(pid, ctxs, eventsByPossession?.get(pid)));
  }
  return out;
}
