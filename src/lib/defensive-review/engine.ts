// Defensive Breakdown engine — pure and deterministic.
//
// Input: oriented event rows (our team attacks +x, our goal at x = 0) for the
// selected matches. Output: every chance we conceded with the tagged chain of
// the 20 seconds before it, a root-cause label taken only from tagged events,
// and the defensive aggregates used by the report maps. Nothing is inferred:
// when no trigger is tagged the cause is "No preceding trigger tagged".
import { isGoalEvent, isShotAttempt, isShotOnTarget, isSuccessOutcome } from "@/lib/matches/outcome-classification";
import { calculateShotXG } from "@/lib/analytics/xg/model";

export interface DREvent {
  id: string;
  match_id: string;
  period: string | null;
  minute: number | null;
  second: number | null;
  event_type: string | null;
  outcome: string | null;
  side: string | null;
  player_id: string | null;
  set_piece?: string | null;
  body_part?: string | null;
  x_start: number | null;
  y_start: number | null;
  x_end?: number | null;
  y_end?: number | null;
  metadata?: unknown;
}

export const CHAIN_WINDOW_S = 25;
/** A penalty kick is retaken long after the foul; anchor the chain on the award. */
export const PENALTY_LOOKBACK_S = 180;
const PITCH_L = 105;
const PITCH_W = 68;

export type ChanceResult = "goal" | "saved" | "off_target";
export type CauseKey =
  | "corner"
  | "free_kick"
  | "throw_in"
  | "penalty"
  | "failed_clearance"
  | "aerial_lost"
  | "turnover_defensive"
  | "turnover_middle"
  | "turnover_attacking"
  | "error"
  | "untagged";

export const CAUSE_LABEL: Record<CauseKey, string> = {
  corner: "Corner conceded",
  free_kick: "Free kick conceded",
  throw_in: "Throw-in against us",
  penalty: "Penalty conceded",
  failed_clearance: "Failed clearance / second ball",
  aerial_lost: "Lost aerial duel",
  turnover_defensive: "Turnover in our defensive third",
  turnover_middle: "Turnover in midfield (transition)",
  turnover_attacking: "Turnover in attacking third (counter)",
  error: "Individual error leading to shot",
  untagged: "No preceding trigger tagged",
};

export interface ChainStep {
  id: string;
  t: number;
  clock: string;
  type: string;
  side: string;
  playerId: string | null;
  success: boolean | null;
  x: number | null;
  y: number | null;
}

export interface ConcededChance {
  id: string;
  matchId: string;
  period: string;
  clock: string;
  minute: number;
  result: ChanceResult;
  /** Folded so x is distance-from-our-goal axis (0 = our goal line). */
  x: number | null;
  y: number | null;
  distanceM: number | null;
  xg: number | null;
  placement: string | null;
  cause: CauseKey;
  factors: CauseKey[];
  setPieceOrigin: boolean;
  chain: ChainStep[];
}

export interface PointRow { id: string; matchId: string; x: number; y: number; playerId: string | null; clock: string }

export interface DefensiveBreakdown {
  matchCount: number;
  eventCount: number;
  kpis: {
    chances: number;
    onTarget: number;
    goals: number;
    saves: number;
    xgAgainst: number | null;
    cornersConceded: number;
    freeKicksConceded: number;
    clearances: number;
    failedClearances: number;
    aerialDuels: number;
    aerialLost: number;
    defensiveThirdLosses: number;
  };
  chances: ConcededChance[];
  causeCounts: { cause: CauseKey; label: string; chances: number; goals: number }[];
  byWindow: { label: string; chances: number; goals: number }[];
  failedClearances: PointRow[];
  clearanceZones: { sixYard: number; box: number; outside: number };
  aerialLost: PointRow[];
  defensiveLosses: PointRow[];
  corners: { left: number; right: number; points: PointRow[] };
  players: {
    playerId: string;
    failedClearances: number;
    aerialLost: number;
    defensiveThirdLosses: number;
    errors: number;
    penaltiesConceded: number;
    inChains: number;
    score: number;
  }[];
}

const tOf = (e: DREvent) => (e.minute ?? 0) * 60 + (e.second ?? 0);
const clockOf = (e: DREvent) => `${String(e.minute ?? 0).padStart(2, "0")}:${String(e.second ?? 0).padStart(2, "0")}`;
const isOpp = (e: DREvent) => e.side === "opponent";
const isOwn = (e: DREvent) => !isOpp(e);
const succ = (e: DREvent): boolean | null =>
  e.outcome == null || e.outcome === "neutral" || /_conceded$/.test(e.event_type ?? "") ? null : isSuccessOutcome(e as never);

/** Fold an opponent location onto our half (our goal at x = 0). */
function fold(x: number | null, y: number | null): { x: number | null; y: number | null } {
  if (x == null || y == null) return { x, y };
  return x > 50 ? { x: 100 - x, y: 100 - y } : { x, y };
}

function distToOurGoal(x: number, y: number) {
  const dx = (x / 100) * PITCH_L;
  const dy = ((y - 50) / 100) * PITCH_W;
  return Math.sqrt(dx * dx + dy * dy);
}

function placementOf(meta: unknown): string | null {
  const m = (meta ?? {}) as { goal_placement?: unknown };
  return typeof m.goal_placement === "string" ? m.goal_placement : null;
}

function causeOfStep(e: DREvent): CauseKey | null {
  const t = e.event_type ?? "";
  if (t === "corner_conceded" || (isOpp(e) && (t === "corner_won" || t === "corner"))) return "corner";
  if (t === "free_kick_conceded" || (isOpp(e) && t === "free_kick")) return "free_kick";
  if (t === "penalty_conceded") return "penalty";
  if (isOpp(e) && t === "throw_in") return "throw_in";
  if (t === "error_leading_to_shot") return "error";
  if (isOwn(e) && t === "clearance" && succ(e) === false) return "failed_clearance";
  if (isOwn(e) && t === "second_ball" && succ(e) === false) return "failed_clearance";
  if (isOwn(e) && t === "aerial_duel" && succ(e) === false) return "aerial_lost";
  if (isOwn(e) && t === "turnover_lost") {
    const x = e.x_start;
    if (x == null || x < 100 / 3) return "turnover_defensive";
    return x < 200 / 3 ? "turnover_middle" : "turnover_attacking";
  }
  return null;
}

// Root-cause priority: the earliest set-piece origin wins, otherwise the
// last breakdown we committed before the shot.
const SET_PIECE: CauseKey[] = ["penalty", "corner", "free_kick", "throw_in"];

const WINDOWS = [
  [0, 15], [15, 30], [30, 45], [45, 60], [60, 75], [75, 999],
] as const;

/** Canonical lost possessions (Defending path) located in our defensive third. */
export interface CanonicalLoss { id: string; matchId: string; x: number; y: number; playerId: string | null }

export function buildDefensiveBreakdown(
  events: readonly DREvent[],
  matchCount: number,
  canonicalDefensiveLosses?: readonly CanonicalLoss[],
): DefensiveBreakdown {
  const byMatch = new Map<string, DREvent[]>();
  for (const e of events) {
    const l = byMatch.get(e.match_id);
    if (l) l.push(e); else byMatch.set(e.match_id, [e]);
  }

  const chances: ConcededChance[] = [];
  for (const [matchId, list] of byMatch) {
    const sorted = [...list].sort((a, b) => (a.period ?? "").localeCompare(b.period ?? "") || tOf(a) - tOf(b) || a.id.localeCompare(b.id));
    // Candidates: opponent shots, conceded goals, our keeper's saves.
    const cands = sorted.filter(
      (e) => (isOpp(e) && isShotAttempt(e as never)) || e.event_type === "conceded_goal" || (isOwn(e) && e.event_type === "save"),
    );
    const rank = (e: DREvent) => (e.event_type === "conceded_goal" ? 3 : isOpp(e) && isShotAttempt(e as never) ? 2 : 1);
    const kept: DREvent[] = [];
    for (const c of cands) {
      const dup = kept.findIndex((k) => (k.period ?? "") === (c.period ?? "") && Math.abs(tOf(k) - tOf(c)) <= 3);
      if (dup < 0) kept.push(c);
      else if (rank(c) > rank(kept[dup])) {
        // keep stronger row, but keep location/placement when the stronger one lacks it
        const prev = kept[dup];
        kept[dup] = {
          ...c,
          x_start: c.x_start ?? prev.x_start,
          y_start: c.y_start ?? prev.y_start,
          metadata: placementOf(c.metadata) ? c.metadata : prev.metadata ?? c.metadata,
          outcome: c.outcome ?? prev.outcome,
        };
        if (prev.event_type === "conceded_goal") kept[dup].event_type = "conceded_goal";
      } else {
        const k = kept[dup];
        if (k.x_start == null && c.x_start != null) kept[dup] = { ...k, x_start: c.x_start, y_start: c.y_start };
        if (!placementOf(k.metadata) && placementOf(c.metadata)) kept[dup] = { ...kept[dup], metadata: c.metadata };
      }
    }
    for (const c of kept) {
      const t = tOf(c);
      const period = c.period ?? "";
      const isGoal = c.event_type === "conceded_goal" || (isShotAttempt(c as never) && isGoalEvent(c as never));
      const onTarget = isGoal || c.event_type === "save" || (isShotAttempt(c as never) && isShotOnTarget(c as never));
      const result: ChanceResult = isGoal ? "goal" : onTarget ? "saved" : "off_target";
      const pen = isGoal
        ? [...sorted].reverse().find((e) => e.event_type === "penalty_conceded" && (e.period ?? "") === period && tOf(e) <= t && t - tOf(e) <= PENALTY_LOOKBACK_S)
        : undefined;
      const from = pen ? tOf(pen) - CHAIN_WINDOW_S : t - CHAIN_WINDOW_S;
      const window = sorted.filter((e) => e.id !== c.id && (e.period ?? "") === period && tOf(e) <= t && tOf(e) >= from && e.event_type !== "conceded_goal" && e.event_type !== "save" && !(isOpp(e) && isShotAttempt(e as never) && Math.abs(tOf(e) - t) <= 3));
      const factors: CauseKey[] = [];
      for (const e of window) {
        const k = causeOfStep(e);
        if (k && !factors.includes(k)) factors.push(k);
      }
      const sp = window.find((e) => { const k = causeOfStep(e); return k != null && SET_PIECE.includes(k); });
      const setPieceTag = typeof c.set_piece === "string" && c.set_piece.length > 0;
      let cause: CauseKey = "untagged";
      if (sp) cause = causeOfStep(sp)!;
      else {
        for (let i = window.length - 1; i >= 0; i--) {
          const k = causeOfStep(window[i]);
          if (k) { cause = k; break; }
        }
      }
      const f = fold(c.x_start, c.y_start);
      let xg: number | null = null;
      if (c.event_type !== "save" && f.x != null && f.y != null) {
        xg = calculateShotXG({ ...(c as object), x_start: 100 - f.x, y_start: 100 - f.y } as never).xg ?? null;
      }
      chances.push({
        id: c.id, matchId, period, clock: clockOf(c), minute: c.minute ?? 0, result,
        x: f.x, y: f.y,
        distanceM: f.x != null && f.y != null ? Math.round(distToOurGoal(f.x, f.y) * 10) / 10 : null,
        xg: xg == null ? null : Math.round(xg * 100) / 100,
        placement: placementOf(c.metadata),
        cause, factors, setPieceOrigin: !!sp || setPieceTag,
        chain: window.map((e) => ({
          id: e.id, t: tOf(e), clock: clockOf(e), type: e.event_type ?? "unknown", side: isOpp(e) ? "opponent" : "own",
          playerId: e.player_id, success: succ(e), x: e.x_start, y: e.y_start,
        })),
      });
    }
  }
  chances.sort((a, b) => a.matchId.localeCompare(b.matchId) || a.period.localeCompare(b.period) || a.minute - b.minute || a.clock.localeCompare(b.clock));

  const own = events.filter(isOwn);
  const pt = (e: DREvent): PointRow | null =>
    e.x_start == null || e.y_start == null ? null : { id: e.id, matchId: e.match_id, x: e.x_start, y: e.y_start, playerId: e.player_id, clock: e.minute == null ? "" : clockOf(e) };
  const clearances = own.filter((e) => e.event_type === "clearance");
  const failedClr = clearances.filter((e) => succ(e) === false);
  const aerials = own.filter((e) => e.event_type === "aerial_duel");
  const aerialLost = aerials.filter((e) => succ(e) === false);
  const defLosses: DREvent[] = canonicalDefensiveLosses
    ? canonicalDefensiveLosses.map((l) => ({ id: l.id, match_id: l.matchId, period: null, minute: null, second: null, event_type: "possession_lost", outcome: null, side: "own", player_id: l.playerId, x_start: l.x, y_start: l.y }))
    : own.filter((e) => e.event_type === "turnover_lost" && e.x_start != null && e.x_start < 100 / 3);
  const cornerRows = events.filter((e) => causeOfStep(e) === "corner");
  const fkRows = events.filter((e) => causeOfStep(e) === "free_kick");

  const zones = { sixYard: 0, box: 0, outside: 0 };
  for (const e of failedClr) {
    if (e.x_start == null || e.y_start == null) continue;
    const xm = (e.x_start / 100) * PITCH_L;
    const ym = Math.abs(((e.y_start - 50) / 100) * PITCH_W);
    if (xm <= 5.5 && ym <= 9.16) zones.sixYard++;
    else if (xm <= 16.5 && ym <= 20.16) zones.box++;
    else zones.outside++;
  }

  const cornerPts: PointRow[] = [];
  for (const e of cornerRows) {
    const f = fold(e.x_start, e.y_start);
    if (f.x != null && f.y != null) cornerPts.push({ id: e.id, matchId: e.match_id, x: f.x, y: f.y, playerId: null, clock: clockOf(e) });
  }

  const xgs = chances.map((c) => c.xg).filter((v): v is number => v != null);
  const causeCounts = (Object.keys(CAUSE_LABEL) as CauseKey[])
    .map((cause) => ({ cause, label: CAUSE_LABEL[cause], chances: chances.filter((c) => c.cause === cause).length, goals: chances.filter((c) => c.cause === cause && c.result === "goal").length }))
    .filter((r) => r.chances > 0)
    .sort((a, b) => b.goals - a.goals || b.chances - a.chances);

  const byWindow = WINDOWS.map(([a, b]) => ({
    label: b === 999 ? "75'+" : `${a}–${b}'`,
    chances: chances.filter((c) => c.minute >= a && c.minute < b).length,
    goals: chances.filter((c) => c.result === "goal" && c.minute >= a && c.minute < b).length,
  }));

  const pmap = new Map<string, DefensiveBreakdown["players"][number]>();
  const P = (id: string) => {
    let r = pmap.get(id);
    if (!r) { r = { playerId: id, failedClearances: 0, aerialLost: 0, defensiveThirdLosses: 0, errors: 0, penaltiesConceded: 0, inChains: 0, score: 0 }; pmap.set(id, r); }
    return r;
  };
  for (const e of failedClr) if (e.player_id) P(e.player_id).failedClearances++;
  for (const e of aerialLost) if (e.player_id) P(e.player_id).aerialLost++;
  for (const e of defLosses) if (e.player_id) P(e.player_id).defensiveThirdLosses++;
  for (const e of own) {
    if (!e.player_id) continue;
    if (e.event_type === "error_leading_to_shot") P(e.player_id).errors++;
    if (e.event_type === "penalty_conceded") P(e.player_id).penaltiesConceded++;
  }
  for (const c of chances) {
    const seen = new Set<string>();
    for (const s of c.chain) if (s.side === "own" && s.playerId && causeOfStep({ ...s, match_id: c.matchId, period: c.period, minute: 0, second: 0, event_type: s.type, outcome: s.success === false ? "unsuccessful" : s.success ? "successful" : null, player_id: s.playerId, x_start: s.x, y_start: s.y }) ) seen.add(s.playerId);
    for (const id of seen) P(id).inChains++;
  }
  const players = [...pmap.values()]
    .map((r) => ({ ...r, score: r.failedClearances + r.aerialLost + r.defensiveThirdLosses + r.errors * 3 + r.penaltiesConceded * 3 + r.inChains * 2 }))
    .filter((r) => r.score > 0)
    .sort((a, b) => b.score - a.score || a.playerId.localeCompare(b.playerId))
    .slice(0, 6);

  return {
    matchCount,
    eventCount: events.length,
    kpis: {
      chances: chances.length,
      onTarget: chances.filter((c) => c.result !== "off_target").length,
      goals: chances.filter((c) => c.result === "goal").length,
      saves: chances.filter((c) => c.result === "saved").length,
      xgAgainst: xgs.length ? Math.round(xgs.reduce((s, v) => s + v, 0) * 100) / 100 : null,
      cornersConceded: cornerRows.length,
      freeKicksConceded: fkRows.length,
      clearances: clearances.length,
      failedClearances: failedClr.length,
      aerialDuels: aerials.length,
      aerialLost: aerialLost.length,
      defensiveThirdLosses: defLosses.length,
    },
    chances,
    causeCounts,
    byWindow,
    failedClearances: failedClr.map(pt).filter((p): p is PointRow => !!p),
    clearanceZones: zones,
    aerialLost: aerialLost.map(pt).filter((p): p is PointRow => !!p),
    defensiveLosses: defLosses.map(pt).filter((p): p is PointRow => !!p),
    corners: { left: cornerPts.filter((p) => p.y < 50).length, right: cornerPts.filter((p) => p.y >= 50).length, points: cornerPts },
    players,
  };
}
