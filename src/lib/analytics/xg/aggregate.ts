// xG aggregation — player, per-match and team.
//
// Team xG is the SUM of the same per-shot values used for players: there is
// exactly one model, one xG per shot event, and no separate team model.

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

const canonical = (e: XgEvent) => e.parent_event_id ?? e.id;

/**
 * Shot-family rows, de-duplicated:
 *  - a child/attribute row folds onto its canonical parent;
 *  - a standalone `goal` row that pairs with a shot/penalty row by the same
 *    player within 10 s is the SAME shot tagged twice (identical rule to the
 *    database score trigger), so only one row survives.
 */
export function dedupeShotEvents(events: readonly XgEvent[]): XgEvent[] {
  const byCanonical = new Map<string, XgEvent>();
  for (const e of events) {
    if (!isShotAttempt(e)) continue;
    const key = canonical(e);
    if (!byCanonical.has(key)) byCanonical.set(key, e);
  }
  const rows = [...byCanonical.values()];
  const t = (e: XgEvent) => (e.minute ?? 0) * 60 + (e.second ?? 0);
  return rows.filter((e) => {
    if (e.event_type !== "goal") return true;
    return !rows.some(
      (o) =>
        o !== e &&
        (o.event_type === "shot" || o.event_type === "penalty") &&
        (o.player_id ?? null) === (e.player_id ?? null) &&
        o.match_id === e.match_id &&
        Math.abs(t(o) - t(e)) <= 10,
    );
  });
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
  /** Goals − xG. Never expressed as Goals / xG. */
  goalsMinusXg: number;
  xgPerShot: number | null;
  xgPer90: number | null;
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
  const goals = shots.filter((s) => isGoalEvent(s.event)).length;
  const locOnly = valued.filter((s) => s.xg.completeness === "location_only").length;
  return {
    shots: shots.length,
    shotsWithValue: valued.length,
    goals,
    totalXg: round3(totalXg),
    goalsMinusXg: round3(goals - totalXg),
    xgPerShot: valued.length > 0 ? round3(totalXg / valued.length) : null,
    xgPer90: minutes > 0 ? round3((totalXg / minutes) * 90) : null,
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
