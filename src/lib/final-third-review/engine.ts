// Final Third & Finishing engine — pure and deterministic.
//
// Input: oriented events (our team attacks +x, 0–100 both axes, y < 50 = left)
// and the sequences the shared Sequence Engine already built. Canonical layers
// are consumed, never redefined:
//   * shots, results, xG, zones, channels, creation → analyseTeamAttacking
//   * final-third / box entry → shot conversion    → analyseAttackingSequences
//   * shot identity and xG per shot                 → shotsWithXG (same input)
// Report-only additions are read straight from tagged rows: the set-piece
// field, and the last own action tagged shortly before each shot (tagged
// order only — never presented as an assist).
import {
  analyseTeamAttacking,
  analyseAttackingSequences,
  type AttackEvent,
  type AttackingSequenceReport,
} from "@/lib/team-attacking";
import { shotsWithXG, type XgEvent } from "@/lib/analytics/xg";
import { isGoalEvent, isShotAttempt, isShotBlocked, isShotOnTarget, isShotOutcomeKnown, isSuccessOutcome } from "@/lib/matches/outcome-classification";
import { isPassEvent } from "@/lib/matches/action-taxonomy";
import type { MatchSequence } from "@/lib/sequences";

export interface FTEvent extends AttackEvent {
  period: string | null;
  body_part?: string | null;
  set_piece?: string | null;
}

/** Seconds before a shot inside which the last own action is read. */
export const LAST_ACTION_WINDOW_S = 10;
/** Seconds before a shot inside which a tagged corner / free kick marks a set-piece origin. */
export const SET_PIECE_WINDOW_S = 15;
/** Seconds of tagged play shown before each goal. */
export const GOAL_CHAIN_S = 20;
/** A shot at or above this xG is a high-quality chance. */
export const BIG_CHANCE_XG = 0.3;
export const FINAL_THIRD_X = 200 / 3;
const PITCH_L = 105;
const PITCH_W = 68;

export type ShotResult = "goal" | "on_target" | "blocked" | "off_target" | "unknown";
export type OriginKey = "penalty" | "corner" | "free_kick" | "throw_in" | "rebound" | "cross" | "through_ball" | "pass" | "carry" | "regain" | "untagged";
export const ORIGIN_LABEL: Record<OriginKey, string> = {
  penalty: "Penalty",
  corner: "Corner",
  free_kick: "Free kick",
  throw_in: "Throw-in",
  rebound: "Rebound / second shot",
  cross: "After a cross",
  through_ball: "After a through ball",
  pass: "After a pass",
  carry: "After a carry / dribble",
  regain: "Straight after a regain",
  untagged: "No action tagged before",
};
const SET_PIECE_ORIGINS: OriginKey[] = ["penalty", "corner", "free_kick", "throw_in"];
export type ZoneKey = "six_yard" | "box" | "outside";
export const ZONE_LABEL: Record<ZoneKey, string> = { six_yard: "6-yard box", box: "Penalty box", outside: "Outside the box" };

export interface Step { id: string; clock: string; type: string; side: "own" | "opponent"; playerId: string | null; success: boolean | null; x: number | null; y: number | null; x2: number | null; y2: number | null }
export interface ShotRow {
  id: string; matchId: string; period: string; minute: number; clock: string;
  playerId: string | null; x: number | null; y: number | null; distanceM: number | null; zone: ZoneKey | null;
  xg: number | null; result: ShotResult; bodyPart: string | null; origin: OriginKey; setPiece: boolean;
  lastAction: Step | null;
}
export interface GoalStory { shotId: string; matchId: string; clock: string; origin: OriginKey; chain: Step[] }

const tOf = (e: { minute?: number | null; second?: number | null }) => (e.minute ?? 0) * 60 + (e.second ?? 0);
const clockOf = (e: { minute?: number | null; second?: number | null }) => `${String(e.minute ?? 0).padStart(2, "0")}:${String(e.second ?? 0).padStart(2, "0")}`;
const isOwn = (e: FTEvent) => e.side !== "opponent";
const has = (v: number | null | undefined): v is number => typeof v === "number" && Number.isFinite(v);
const r2 = (v: number) => Math.round(v * 100) / 100;
const share = (a: number, b: number) => (b > 0 ? Math.round((a / b) * 100) : null);
const order = (a: FTEvent, b: FTEvent) => (a.period ?? "").localeCompare(b.period ?? "") || tOf(a) - tOf(b) || a.id.localeCompare(b.id);
const succ = (e: FTEvent): boolean | null => (e.outcome == null || e.outcome === "neutral" ? null : isSuccessOutcome(e));

export function resultOf(e: FTEvent): ShotResult {
  if (isGoalEvent(e)) return "goal";
  if (isShotOnTarget(e)) return "on_target";
  if (isShotBlocked(e)) return "blocked";
  return isShotOutcomeKnown(e) ? "off_target" : "unknown";
}

export function zoneOfShot(x: number, y: number): ZoneKey {
  const xm = ((100 - x) / 100) * PITCH_L;
  const ym = Math.abs(((y - 50) / 100) * PITCH_W);
  if (xm <= 5.5 && ym <= 9.16) return "six_yard";
  if (xm <= 16.5 && ym <= 20.16) return "box";
  return "outside";
}

const SET_PIECE_FIELD: Record<string, OriginKey> = { penalty: "penalty", corner: "corner", free_kick: "free_kick", throw_in: "throw_in" };
const CARRY = new Set(["dribble", "progressive_carry", "carry"]);
const REGAIN = new Set(["turnover_won", "interception", "tackle", "recovery", "second_ball"]);
const IGNORE_BEFORE = new Set(["goal", "assist", "note", "substitution_in", "substitution_out", "yellow_card", "red_card", "chance_created", "foul_won", "offside"]);

const step = (e: FTEvent): Step => ({
  id: e.id, clock: clockOf(e), type: e.event_type ?? "unknown", side: isOwn(e) ? "own" : "opponent", playerId: e.player_id,
  success: succ(e), x: e.x_start ?? null, y: e.y_start ?? null, x2: e.x_end ?? null, y2: e.y_end ?? null,
});

/** Classify the origin of one shot from the tagged rows before it (same match, same period). */
export function originOf(shot: FTEvent, before: readonly FTEvent[], penalty: boolean): { origin: OriginKey; last: FTEvent | null } {
  const field = shot.set_piece ? SET_PIECE_FIELD[shot.set_piece] : undefined;
  const t = tOf(shot);
  const own = before.filter((e) => isOwn(e) && e.id !== shot.id && !IGNORE_BEFORE.has(e.event_type ?? ""));
  const recent = own.filter((e) => t - tOf(e) <= LAST_ACTION_WINDOW_S);
  const last = recent.length ? recent[recent.length - 1] : null;
  if (penalty) return { origin: "penalty", last };
  if (field) return { origin: field, last };
  const sp = own.filter((e) => t - tOf(e) <= SET_PIECE_WINDOW_S).reverse()
    .find((e) => e.event_type === "corner_won" || e.event_type === "corner" || e.event_type === "free_kick");
  if (sp) return { origin: sp.event_type === "free_kick" ? "free_kick" : "corner", last };
  if (!last) return { origin: "untagged", last: null };
  const ty = last.event_type ?? "";
  if (isShotAttempt(last) && t - tOf(last) <= 5) return { origin: "rebound", last };
  if (ty === "cross") return { origin: "cross", last };
  if (ty === "through_ball") return { origin: "through_ball", last };
  if (CARRY.has(ty)) return { origin: "carry", last };
  if (REGAIN.has(ty)) return { origin: "regain", last };
  if (isPassEvent(last) || ty === "pass_key" || ty === "progressive_pass" || ty === "box_entry") return { origin: "pass", last };
  return { origin: "untagged", last };
}

const WINDOWS = [[0, 15], [15, 30], [30, 45], [45, 60], [60, 75], [75, 999]] as const;

export function buildFinalThirdBreakdown(events: readonly FTEvent[], matchCount: number, sequences: readonly MatchSequence[] = []) {
  const own = events.filter(isOwn);
  const attacking = analyseTeamAttacking(events, matchCount);
  const seq: AttackingSequenceReport = analyseAttackingSequences(sequences, 10);

  const byMatch = new Map<string, FTEvent[]>();
  for (const e of events) { const l = byMatch.get(e.match_id); if (l) l.push(e); else byMatch.set(e.match_id, [e]); }
  for (const l of byMatch.values()) l.sort(order);

  // Same canonical shot set and xG as analyseTeamAttacking (identical input).
  const canonical = shotsWithXG(own.filter((e) => isShotAttempt(e) || isGoalEvent(e)) as unknown as XgEvent[]);
  const shots: ShotRow[] = [];
  const goals: GoalStory[] = [];
  for (const { event, xg } of canonical) {
    const e = event as unknown as FTEvent;
    const list = byMatch.get(e.match_id) ?? [];
    const idx = list.findIndex((x) => x.id === e.id);
    const before = list.slice(0, Math.max(0, idx)).filter((x) => (x.period ?? "") === (e.period ?? "") && tOf(x) <= tOf(e));
    const { origin, last } = originOf(e, before, !!xg.isPenalty);
    const located = has(e.x_start) && has(e.y_start);
    const dx = located ? ((100 - e.x_start!) / 100) * PITCH_L : 0;
    const dy = located ? ((e.y_start! - 50) / 100) * PITCH_W : 0;
    const row: ShotRow = {
      id: e.id, matchId: e.match_id, period: e.period ?? "", minute: e.minute ?? 0, clock: clockOf(e), playerId: e.player_id,
      x: located ? e.x_start! : null, y: located ? e.y_start! : null,
      distanceM: located ? Math.round(Math.sqrt(dx * dx + dy * dy) * 10) / 10 : null,
      zone: located ? zoneOfShot(e.x_start!, e.y_start!) : null,
      xg: xg.xg == null ? null : r2(xg.xg), result: resultOf(e), bodyPart: e.body_part ?? null,
      origin, setPiece: SET_PIECE_ORIGINS.includes(origin), lastAction: last ? step(last) : null,
    };
    shots.push(row);
    if (row.result === "goal") {
      const t = tOf(e);
      goals.push({ shotId: e.id, matchId: e.match_id, clock: row.clock, origin, chain: before.filter((x) => t - tOf(x) <= GOAL_CHAIN_S && !IGNORE_BEFORE.has(x.event_type ?? "")).map(step) });
    }
  }
  shots.sort((a, b) => a.matchId.localeCompare(b.matchId) || a.period.localeCompare(b.period) || a.minute - b.minute || a.clock.localeCompare(b.clock) || a.id.localeCompare(b.id));

  const agg = <K extends string>(keyOf: (s: ShotRow) => K | null, keys: readonly K[], label: (k: K) => string) =>
    keys.map((k) => {
      const rows = shots.filter((s) => keyOf(s) === k);
      const valued = rows.filter((s) => s.xg != null);
      return { key: k, label: label(k), shots: rows.length, onTarget: rows.filter((s) => s.result === "goal" || s.result === "on_target").length, goals: rows.filter((s) => s.result === "goal").length, xg: valued.length ? r2(valued.reduce((a, s) => a + s.xg!, 0)) : null };
    }).filter((r) => r.shots > 0);

  const origins = agg((s) => s.origin, Object.keys(ORIGIN_LABEL) as OriginKey[], (k) => ORIGIN_LABEL[k]).sort((a, b) => b.shots - a.shots);
  const zones = agg((s) => s.zone, ["six_yard", "box", "outside"] as const, (k) => ZONE_LABEL[k]);
  const bodyParts = agg((s) => s.bodyPart ?? "unknown", ["right_foot", "left_foot", "head", "other", "unknown"] as const, (k) => k);
  const byWindow = WINDOWS.map(([a, b]) => {
    const rows = shots.filter((s) => s.minute >= a && s.minute < b);
    return { label: b === 999 ? "75'+" : `${a}–${b}'`, shots: rows.length, goals: rows.filter((s) => s.result === "goal").length };
  });
  const big = shots.filter((s) => s.xg != null && s.xg >= BIG_CHANCE_XG && s.origin !== "penalty");

  // Crosses (own, tagged): side by start, delivery drawn exactly as tagged.
  const crosses = own.filter((e) => e.event_type === "cross");
  const crossOk = crosses.filter((e) => isSuccessOutcome(e));
  const crossLines = crosses.filter((e) => has(e.x_start) && has(e.y_start) && has(e.x_end) && has(e.y_end))
    .map((e) => ({ id: e.id, x1: e.x_start!, y1: e.y_start!, x2: e.x_end!, y2: e.y_end!, ok: isSuccessOutcome(e), playerId: e.player_id }));
  const side = (rows: FTEvent[], left: boolean) => rows.filter((e) => has(e.y_start) && (left ? e.y_start! < 50 : e.y_start! >= 50));

  // Passing inside the final third (by pass start).
  const ftPasses = own.filter((e) => isPassEvent(e) && has(e.x_start) && e.x_start! >= FINAL_THIRD_X);
  const ftOk = ftPasses.filter((e) => isSuccessOutcome(e)).length;

  // Players.
  type Fin = { playerId: string; shots: number; onTarget: number; goals: number; xg: number; valued: number; bigChances: number; bigMissed: number };
  const fin = new Map<string, Fin>();
  for (const s of shots) {
    if (!s.playerId) continue;
    const p = fin.get(s.playerId) ?? { playerId: s.playerId, shots: 0, onTarget: 0, goals: 0, xg: 0, valued: 0, bigChances: 0, bigMissed: 0 };
    p.shots++; if (s.result === "goal" || s.result === "on_target") p.onTarget++; if (s.result === "goal") p.goals++;
    if (s.xg != null) { p.xg += s.xg; p.valued++; }
    if (big.includes(s)) { p.bigChances++; if (s.result !== "goal") p.bigMissed++; }
    fin.set(s.playerId, p);
  }
  type Cre = { playerId: string; lastActionBeforeShot: number; keyPasses: number; throughBalls: number; crosses: number; crossesCompleted: number };
  const cre = new Map<string, Cre>();
  const C = (id: string) => { let c = cre.get(id); if (!c) cre.set(id, (c = { playerId: id, lastActionBeforeShot: 0, keyPasses: 0, throughBalls: 0, crosses: 0, crossesCompleted: 0 })); return c; };
  for (const s of shots) if (s.lastAction?.playerId && s.lastAction.playerId !== s.playerId && !s.setPiece && s.origin !== "rebound") C(s.lastAction.playerId).lastActionBeforeShot++;
  for (const e of own) {
    if (!e.player_id) continue;
    if (e.event_type === "pass_key") C(e.player_id).keyPasses++;
    if (e.event_type === "through_ball") C(e.player_id).throughBalls++;
    if (e.event_type === "cross") { const c = C(e.player_id); c.crosses++; if (isSuccessOutcome(e)) c.crossesCompleted++; }
  }

  const a = attacking;
  return {
    matchCount,
    kpis: {
      shots: a.shots.attempts, onTarget: a.shots.onTarget, blocked: a.shots.blocked, goals: a.shots.goals,
      xg: a.xg.valued ? a.xg.total : null, npxg: a.xg.valued ? a.xg.nonPenalty : null, xgPerShot: a.xg.perShot, goalsMinusXg: a.xg.goalsMinusXg,
      shotConversion: a.shotConversion, onTargetShare: a.onTargetShare, boxTouches: a.boxTouches,
      bigChances: big.length, bigChancesScored: big.filter((s) => s.result === "goal").length,
      setPieceShots: shots.filter((s) => s.setPiece).length, setPieceGoals: shots.filter((s) => s.setPiece && s.result === "goal").length,
      crosses: crosses.length, crossesCompleted: crossOk.length, crossAccuracy: share(crossOk.length, crosses.length),
      finalThirdPasses: ftPasses.length, finalThirdPassAccuracy: share(ftOk, ftPasses.length),
      shotsPerMatch: Math.round((a.shots.attempts / Math.max(1, matchCount)) * 10) / 10,
      unlocatedShots: a.shots.withoutLocation, unknownResult: shots.filter((s) => s.result === "unknown").length,
    },
    shots, goals, origins, zones, bodyParts, byWindow,
    bigMissed: big.filter((s) => s.result !== "goal"),
    shotChannels: a.shotChannels,
    creation: a.creation.map((c) => ({ type: c.type, label: c.label, attempts: c.totals.attempts, successful: c.totals.successful, fromFinalThird: c.fromFinalThird })),
    crosses: { left: side(crosses, true).length, leftOk: side(crossOk, true).length, right: side(crosses, false).length, rightOk: side(crossOk, false).length, lines: crossLines },
    funnel: {
      sequences: seq.sequences, finalThirdEntries: seq.finalThirdEntries, boxEntries: seq.boxEntries,
      shotProducing: seq.shotProducing, goalProducing: seq.goalProducing,
      finalThirdToShot: seq.finalThirdToShot, boxEntryToShot: seq.boxEntryToShot, sequenceToShot: seq.sequenceToShot,
    },
    finishers: [...fin.values()].map((p) => ({ ...p, xg: p.valued ? r2(p.xg) : null, goalsMinusXg: p.valued ? r2(p.goals - p.xg) : null }))
      .sort((x, y) => y.goals - x.goals || y.shots - x.shots || x.playerId.localeCompare(y.playerId)),
    creators: [...cre.values()].filter((c) => c.lastActionBeforeShot + c.keyPasses + c.throughBalls + c.crosses > 0)
      .sort((x, y) => y.lastActionBeforeShot + y.keyPasses - (x.lastActionBeforeShot + x.keyPasses) || y.crossesCompleted - x.crossesCompleted || x.playerId.localeCompare(y.playerId)),
  };
}
export type FinalThirdBreakdown = ReturnType<typeof buildFinalThirdBreakdown>;
