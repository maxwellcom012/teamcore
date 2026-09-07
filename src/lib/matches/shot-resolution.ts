// Canonical shot resolution — the ONE place that decides how many shooting
// attempts a set of tagged events represents.
//
// The tagging taxonomy allows the same attempt to be recorded more than once:
//   * a `shot` row plus a standalone `goal` row for the goal it produced;
//   * a `penalty` row plus a `goal` row;
//   * a parent action row plus attribute/child rows (`parent_event_id`).
//
// A goal is the RESULT of a shot, never an extra shot. This module collapses
// those rows to one canonical attempt each, using exactly the same ±10 s
// pairing window as the database score trigger, so Match Analysis, Player
// Analysis, Team Analysis, Visualization and xG all agree.
//
// Nothing is deleted or re-tagged: resolution happens at read time only.

import {
  isShotAttempt,
  shotTotals,
  type ClassifiableEvent,
  type ShotTotals,
} from "./outcome-classification";

/** Pairing window shared with the database score trigger. */
export const SHOT_PAIR_WINDOW_SECONDS = 10;

export interface ResolvableShotEvent extends ClassifiableEvent {
  id: string;
  match_id?: string | null;
  player_id?: string | null;
  side?: string | null;
  minute?: number | null;
  second?: number | null;
  parent_event_id?: string | null;
}

/** A child/attribute row folds onto the action it belongs to. */
export function canonicalEventId(e: { id: string; parent_event_id?: string | null }): string {
  return e.parent_event_id ?? e.id;
}

const clock = (e: ResolvableShotEvent) => (e.minute ?? 0) * 60 + (e.second ?? 0);

/** Same shooter when a player is tagged, otherwise same team. */
function sameActor(a: ResolvableShotEvent, b: ResolvableShotEvent): boolean {
  if (a.player_id && b.player_id) return a.player_id === b.player_id;
  return (a.side ?? null) === (b.side ?? null);
}

/**
 * One row per shooting attempt. `goal` rows that describe an attempt already
 * recorded as a `shot`/`penalty` by the same actor within the pairing window
 * are dropped — the surviving shot still counts as a goal through
 * `classifyOutcome`, so goals are never lost.
 */
export function resolveShotAttempts<T extends ResolvableShotEvent>(
  events: readonly T[],
): T[] {
  const byCanonical = new Map<string, T>();
  for (const e of events) {
    if (!isShotAttempt(e)) continue;
    const key = canonicalEventId(e);
    if (!byCanonical.has(key)) byCanonical.set(key, e);
  }
  const rows = [...byCanonical.values()];
  const pairedShot = (goal: T): T | undefined =>
    rows.find(
      (o) =>
        o !== goal &&
        (o.event_type === "shot" || o.event_type === "penalty") &&
        (o.match_id ?? null) === (goal.match_id ?? null) &&
        sameActor(o, goal) &&
        Math.abs(clock(o) - clock(goal)) <= SHOT_PAIR_WINDOW_SECONDS,
    );

  // Shots that produced a separately tagged goal keep the goal meaning, so
  // collapsing the duplicate row can never lose a goal.
  const promoted = new Set<T>();
  for (const e of rows) {
    if (e.event_type !== "goal") continue;
    const shot = pairedShot(e);
    if (shot) promoted.add(shot);
  }

  return rows
    .filter((e) => e.event_type !== "goal" || !pairedShot(e))
    .map((e) => (promoted.has(e) ? { ...e, outcome: "goal" } : e));
}


/** Rows removed by resolution — reported by the data-quality checks. */
export function duplicateShotRows<T extends ResolvableShotEvent>(events: readonly T[]): T[] {
  const kept = new Set(resolveShotAttempts(events).map((e) => e.id));
  return events.filter((e) => isShotAttempt(e) && !kept.has(e.id));
}

/**
 * Shot volume and accuracy after de-duplication — the single entry point every
 * screen should use for shooting numbers.
 */
export function resolvedShotTotals<T extends ResolvableShotEvent>(
  events: readonly T[],
): ShotTotals {
  return shotTotals(resolveShotAttempts(events));
}
