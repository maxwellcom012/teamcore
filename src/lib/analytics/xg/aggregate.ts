// xG aggregation — player, per-match and team.
//
// Team xG is the SUM of the same per-shot values used for players: there is
// exactly one model, one xG per shot event, and no separate team model.

import { canonicalEventId, resolveShotAttempts } from "@/lib/matches/shot-resolution";
import {
  isShotAttempt,
  isGoalEvent,
} from "@/lib/matches/outcome-classification";
import { calculateShotXG, type ShotInput, type ShotXG } from "./model";
import { XG_MODEL_NAME, XG_MODEL_VERSION } from "./config";

/** Any event row that can be read as a shot. */
export interface XgEvent extends ShotInput {
  match_id: string;
  player_id?: string | null;
  side?: string | null;
  minute?: number;
  second?: number;
  parent_event_id?: string | null;
}

/** One shot with its xG, keyed by the canonical event id (never duplicated). */
export interface ShotWithXG {
  event: XgEvent;
  xg: ShotXG;
}

const canonical = canonicalEventId;

/**
 * Shot-family rows, de-duplicated:
 *  - a child/attribute row folds onto its canonical parent;
 *  - a standalone `goal` row that pairs with a shot/penalty row by the same
 *    player within 10 s is the SAME shot tagged twice (identical rule to the
 *    database score trigger), so only one row survives.
 */
export function dedupeShotEvents(events: readonly XgEvent[]): XgEvent[] {
  return resolveShotAttempts(events);
}

/** Per-shot xG for a set of events. At most one value per canonical shot. */
export function shotsWithXG(events: readonly XgEvent[]): ShotWithXG[] {
  return dedupeShotEvents(events).map((event) => ({ event, xg: calculateShotXG(event) }));
}

export interface XgSummary {
  shots: number;
  /** Shots that produced an xG value (a location, or a penalty). */
  shotsWithValue: number;
  goals: number;
  totalXg: number;
  /**
   * xG contributed by penalties only (fixed model value per penalty).
   * Penalties stay inside `totalXg` — this simply makes them separable.
   */
  penaltyXg: number;
  /** Non-penalty xG (npxG): open play + non-penalty set pieces. */
  nonPenaltyXg: number;
  /** Penalty attempts the model valued. */
  penaltyAttempts: number;
  /** Penalties that were scored. */
  penaltyGoals: number;
  /** Goals excluding penalties — the counterpart of npxG. */
  nonPenaltyGoals: number;
  /** Goals − xG. Never expressed as Goals / xG. */
  goalsMinusXg: number;
  /** Non-penalty goals − npxG. */
  nonPenaltyGoalsMinusXg: number;
  xgPerShot: number | null;
  xgPer90: number | null;
  /** npxG per 90 — the rate coaches should read for open-play chance quality. */
  nonPenaltyXgPer90: number | null;
  minutes: number;
  modelVersion: string;
  modelName: string;
  /** Share of valued shots computed from location only (lowest completeness). */
  locationOnlyShare: number | null;
}

const round3 = (v: number) => Math.round(v * 1000) / 1000;

/** Player (or any event subset) xG summary. Minutes drive the per-90 rate. */
export function summariseXG(events: readonly XgEvent[], minutes: number): XgSummary {
  const shots = shotsWithXG(events);
  const valued = shots.filter((s) => s.xg.xg != null);
  const totalXg = valued.reduce((a, s) => a + (s.xg.xg ?? 0), 0);
  const penaltyValued = valued.filter((s) => s.xg.isPenalty);
  const penaltyXg = penaltyValued.reduce((a, s) => a + (s.xg.xg ?? 0), 0);
  const nonPenaltyXg = totalXg - penaltyXg;
  const goalShots = shots.filter((s) => isGoalEvent(s.event));
  const goals = goalShots.length;
  // A scored penalty is a goal AND a penalty: it counts in goals, and is
  // excluded from non-penalty goals so npxG has a matching goal count.
  const penaltyGoals = goalShots.filter((s) => s.xg.isPenalty).length;
  const locOnly = valued.filter((s) => s.xg.completeness === "location_only").length;
  return {
    shots: shots.length,
    shotsWithValue: valued.length,
    goals,
    totalXg: round3(totalXg),
    penaltyXg: round3(penaltyXg),
    nonPenaltyXg: round3(nonPenaltyXg),
    penaltyAttempts: penaltyValued.length,
    penaltyGoals,
    nonPenaltyGoals: goals - penaltyGoals,
    goalsMinusXg: round3(goals - totalXg),
    nonPenaltyGoalsMinusXg: round3(goals - penaltyGoals - nonPenaltyXg),
    xgPerShot: valued.length > 0 ? round3(totalXg / valued.length) : null,
    xgPer90: minutes > 0 ? round3((totalXg / minutes) * 90) : null,
    nonPenaltyXgPer90: minutes > 0 ? round3((nonPenaltyXg / minutes) * 90) : null,
    minutes,
    modelVersion: XG_MODEL_VERSION,
    modelName: XG_MODEL_NAME,
    locationOnlyShare: valued.length > 0 ? locOnly / valued.length : null,
  };
}


export interface MatchXgPoint {
  matchId: string;
  xg: number;
  shots: number;
  goals: number;
}

/** xG per match — ready for the match-trend charts. */
export function xgByMatch(events: readonly XgEvent[]): MatchXgPoint[] {
  const buckets = new Map<string, MatchXgPoint>();
  for (const s of shotsWithXG(events)) {
    const key = s.event.match_id;
    const b =
      buckets.get(key) ?? { matchId: key, xg: 0, shots: 0, goals: 0 };
    b.shots += 1;
    b.xg += s.xg.xg ?? 0;
    if (isGoalEvent(s.event)) b.goals += 1;
    buckets.set(key, b);
  }
  return [...buckets.values()].map((b) => ({ ...b, xg: round3(b.xg) }));
}

export interface TeamXgSummary {
  matches: number;
  minutes: number;
  totalXg: number;
  xgPerMatch: number | null;
  xgPer90: number | null;
  goals: number;
  goalsMinusXg: number;
  xgFor: number;
  xgAgainst: number;
  /** Penalty xG inside `xgFor` (fixed model value per penalty). */
  penaltyXgFor: number;
  /** Non-penalty xG For (npxG): xgFor − penaltyXgFor. */
  nonPenaltyXgFor: number;
  penaltyAttempts: number;
  penaltyGoals: number;
  nonPenaltyGoals: number;
  nonPenaltyXgPerMatch: number | null;
  nonPenaltyGoalsMinusXg: number;
  shots: number;
  shotsAgainst: number;
  modelVersion: string;
  modelName: string;
  /** xG For / xG Against per match, ready for team trend charts. */
  byMatch: Array<{ matchId: string; xgFor: number; xgAgainst: number }>;
}


/**
 * Team xG. `events` may contain both sides: own-side shots make up xG For and
 * opponent-side shots xG Against, aggregated from the identical per-shot model.
 */
export function summariseTeamXG(
  events: readonly XgEvent[],
  opts: { matches: number; minutes?: number },
): TeamXgSummary {
  const own = events.filter((e) => (e.side ?? "own") === "own");
  const against = events.filter((e) => e.side === "opponent");
  const minutes = opts.minutes ?? opts.matches * 90;
  const forSummary = summariseXG(own, minutes);
  const againstSummary = summariseXG(against, minutes);

  const forByMatch = new Map(xgByMatch(own).map((m) => [m.matchId, m.xg]));
  const againstByMatch = new Map(xgByMatch(against).map((m) => [m.matchId, m.xg]));
  const matchIds = new Set([...forByMatch.keys(), ...againstByMatch.keys()]);

  return {
    matches: opts.matches,
    minutes,
    totalXg: forSummary.totalXg,
    xgPerMatch: opts.matches > 0 ? round3(forSummary.totalXg / opts.matches) : null,
    xgPer90: forSummary.xgPer90,
    goals: forSummary.goals,
    goalsMinusXg: forSummary.goalsMinusXg,
    xgFor: forSummary.totalXg,
    xgAgainst: againstSummary.totalXg,
    penaltyXgFor: forSummary.penaltyXg,
    nonPenaltyXgFor: forSummary.nonPenaltyXg,
    penaltyAttempts: forSummary.penaltyAttempts,
    penaltyGoals: forSummary.penaltyGoals,
    nonPenaltyGoals: forSummary.nonPenaltyGoals,
    nonPenaltyXgPerMatch:
      opts.matches > 0 ? round3(forSummary.nonPenaltyXg / opts.matches) : null,
    nonPenaltyGoalsMinusXg: forSummary.nonPenaltyGoalsMinusXg,
    shots: forSummary.shots,
    shotsAgainst: againstSummary.shots,

    modelVersion: XG_MODEL_VERSION,
    modelName: XG_MODEL_NAME,
    byMatch: [...matchIds].map((id) => ({
      matchId: id,
      xgFor: forByMatch.get(id) ?? 0,
      xgAgainst: againstByMatch.get(id) ?? 0,
    })),
  };
}
