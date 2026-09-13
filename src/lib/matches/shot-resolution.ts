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
  classifyOutcome,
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
 * One row per shooting attempt. A `goal` row that describes an attempt already
 * recorded as a `shot`/`penalty` by the same actor within the pairing window is
 * folded onto that shot — the surviving shot still counts as a goal through
 * `classifyOutcome`, so goals are never lost.
 *
 * Pairing is strictly ONE-TO-ONE: every goal consumes at most one shot row, and
 * a shot row can absorb at most one goal. Several matches were tagged before
 * video timing existed and carry the same clock (0:00 / 45:00) on every event;
 * without this rule the ±10 s window folded every goal of a half onto the same
 * shot and real goals disappeared. A goal row that finds no free partner stays
 * as its own attempt instead of being dropped.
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

  const claimed = new Set<T>();
  const promoted = new Set<T>();
  const foldedGoals = new Set<T>();

  // A row whose own recorded result ALREADY means a goal (a converted penalty,
  // or a shot tagged "Goal") is the attempt the goal row describes. It must
  // absorb that goal row, otherwise the goal is counted twice: once on the
  // scoring row itself and once on a plain shot that claimed the goal row.
  const alreadyScored = (e: T): boolean =>
    classifyOutcome(e.event_type, e.outcome).countsAsGoal;

  const candidates = (goal: T): T[] =>
    rows
      .filter(
        (o) =>
          o !== goal &&
          !claimed.has(o) &&
          (o.event_type === "shot" || o.event_type === "penalty") &&
          (o.match_id ?? null) === (goal.match_id ?? null) &&
          sameActor(o, goal) &&
          Math.abs(clock(o) - clock(goal)) <= SHOT_PAIR_WINDOW_SECONDS,
      )
      // Scoring rows first, then closest in time, so real timing always wins
      // over an arbitrary row.
      .sort((a, b) => {
        const scored = Number(alreadyScored(b)) - Number(alreadyScored(a));
        if (scored !== 0) return scored;
        return Math.abs(clock(a) - clock(goal)) - Math.abs(clock(b) - clock(goal));
      });


  for (const e of rows) {
    if (e.event_type !== "goal") continue;
    const shot = candidates(e)[0];
    if (!shot) continue;
    claimed.add(shot);
    promoted.add(shot);
    foldedGoals.add(e);
  }

  const goalRows = rows.filter((e) => e.event_type === "goal");

  /**
   * A converted penalty (or a shot tagged "Goal") that could not be paired,
   * while a dedicated `goal` row for the same team already exists inside the
   * pairing window, is the SAME goal tagged twice by a different name. The
   * official score uses exactly this rule, so the attempt stays a shot on
   * target and the goal is counted once, through the goal row.
   */
  const duplicateScorer = (e: T): boolean =>
    !promoted.has(e) &&
    e.event_type !== "goal" &&
    alreadyScored(e) &&
    goalRows.some(
      (g) =>
        (g.match_id ?? null) === (e.match_id ?? null) &&
        (g.side ?? null) === (e.side ?? null) &&
        Math.abs(clock(g) - clock(e)) <= SHOT_PAIR_WINDOW_SECONDS,
    );

  return rows
    .filter((e) => !foldedGoals.has(e))
    .map((e) => {
      if (promoted.has(e)) return { ...e, outcome: "goal" };
      if (duplicateScorer(e)) return { ...e, outcome: "on_target" };
      return e;
    });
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
