// Team game flow — WHEN and UNDER WHICH SCORELINE things happen, plus
// flank balance and set-piece follow-up. Pure aggregation over events the
// Team Statistics engine already scoped and oriented (we attack +x).
// Reuses the canonical shot/goal/loss/xG definitions; redefines nothing.
// Opponent rows are situations against us, never opponent-team analysis.

import { isBallLoss } from "@/lib/matches/action-taxonomy";
import { isGoalEvent, isShotAttempt, isShotBlocked, isShotOnTarget, isShotOutcomeKnown } from "@/lib/matches/outcome-classification";
import { shotsWithXG, type XgEvent } from "@/lib/analytics/xg";
import { CONCEDED_GOAL_TYPE } from "@/lib/matches/conceded-goal";
import { CHANNELS, channelOfY, type ChannelKey } from "@/components/matches/maps/map-engine/channels";

export interface FlowEvent {
  id: string;
  match_id: string;
  event_type: string;
  outcome: string;
  side: string;
  period?: string | null;
  minute?: number | null;
  second?: number | null;
  x_start?: number | null;
  y_start?: number | null;
  x_end?: number | null;
  y_end?: number | null;
  tags?: string[] | null;
  player_id?: string | null;
  body_part?: string | null;
  set_piece?: string | null;
}

/** Minutes above this are tagging errors: kept out and counted, never moved. */
export const MAX_VALID_MINUTE = 130;

const isOwn = (e: FlowEvent) => e.side !== "opponent";
const isOpp = (e: FlowEvent) => e.side === "opponent";
const isConceded = (e: FlowEvent) => e.event_type === CONCEDED_GOAL_TYPE;
const isShotRow = (e: FlowEvent) => isShotAttempt(e) || isGoalEvent(e);

function clock(e: FlowEvent): number | null {
  const m = e.minute;
  if (m == null || m < 0 || m > MAX_VALID_MINUTE) return null;
  return m * 60 + (e.second ?? 0);
}

function xgById(rows: FlowEvent[]): Map<string, number | null> {
  const out = new Map<string, number | null>();
  for (const { event, xg } of shotsWithXG(rows as unknown as XgEvent[])) {
    out.set((event as unknown as FlowEvent).id, xg.xg ?? null);
  }
  return out;
}

// ---------------- 1. 15-minute periods ----------------

export interface PeriodBin {
  key: string;
  label: string;
  shotsFor: number;
  xgFor: number;
  goalsFor: number;
  goalsAgainst: number;
  losses: number;
}

const BIN_LABELS = ["0-15", "15-30", "30-45", "45-60", "60-75", "75-90", "90+"];

function binOf(e: FlowEvent): number | null {
  const m = e.minute;
  if (m == null || m < 0 || m > MAX_VALID_MINUTE) return null;
  // First-half stoppage time stays in the first half.
  if (e.period === "first_half" && m >= 45) return 2;
  if (m >= 90) return 6;
  return Math.min(5, Math.floor(m / 15));
}

export interface GameFlowAnalysis {
  bins: PeriodBin[];
  untimed: number;
  states: GameStateRow[];
  matchesWithGoals: number;
}

export type GameState = "leading" | "level" | "trailing";

export interface GameStateRow {
  state: GameState;
  label: string;
  minutes: number;
  shotsFor: number;
  xgFor: number;
  goalsAgainst: number;
  losses: number;
  /** Per 10 minutes in this state; null when < 10 minutes were spent there. */
  shotsForPer10: number | null;
  xgForPer10: number | null;
  goalsAgainstPer10: number | null;
  lossesPer10: number | null;
}

const STATE_LABEL: Record<GameState, string> = {
  leading: "When we lead",
  level: "When level",
  trailing: "When we trail",
};

const round = (v: number, d = 2) => Math.round(v * 10 ** d) / 10 ** d;

export function analyseGameFlow(events: readonly FlowEvent[]): GameFlowAnalysis {
  const all = [...events];
  const ownShots = all.filter((e) => isOwn(e) && isShotRow(e));
  const xg = xgById(ownShots);
  const ownShotIds = new Set(xg.keys()); // canonical attempts only
  // Only goals against us are tagged (no opponent shot tagging), so the
  // "against" side is goals conceded — never estimated shots.
  const oppShotIds = new Set(all.filter(isConceded).map((e) => e.id));

  const bins: PeriodBin[] = BIN_LABELS.map((label) => ({
    key: label,
    label,
    shotsFor: 0,
    xgFor: 0,
    goalsFor: 0,
    goalsAgainst: 0,
    losses: 0,
  }));
  let untimed = 0;

  for (const e of all) {
    const relevant =
      ownShotIds.has(e.id) || oppShotIds.has(e.id) || (isOwn(e) && isBallLoss(e));
    if (!relevant) continue;
    const b = binOf(e);
    if (b == null) {
      untimed++;
      continue;
    }
    const bin = bins[b]!;
    if (ownShotIds.has(e.id)) {
      bin.shotsFor++;
      bin.xgFor += xg.get(e.id) ?? 0;
      if (isGoalEvent(e)) bin.goalsFor++;
    } else if (oppShotIds.has(e.id)) {
      bin.goalsAgainst++;
    } else {
      bin.losses++;
    }
  }
  for (const b of bins) b.xgFor = round(b.xgFor);

  // ---------------- 2. game state ----------------
  const acc: Record<GameState, Omit<GameStateRow, "label" | "state" | `${string}Per10`>> = {
    leading: { minutes: 0, shotsFor: 0, xgFor: 0, goalsAgainst: 0, losses: 0 },
    level: { minutes: 0, shotsFor: 0, xgFor: 0, goalsAgainst: 0, losses: 0 },
    trailing: { minutes: 0, shotsFor: 0, xgFor: 0, goalsAgainst: 0, losses: 0 },
  };
  const byMatch = new Map<string, FlowEvent[]>();
  for (const e of all) {
    if (clock(e) == null) continue;
    const l = byMatch.get(e.match_id);
    if (l) l.push(e);
    else byMatch.set(e.match_id, [e]);
  }
  let matchesWithGoals = 0;
  for (const list of byMatch.values()) {
    list.sort((a, b) => clock(a)! - clock(b)!);
    const end = Math.max(90 * 60, clock(list[list.length - 1]!)!);
    let gf = 0;
    let ga = 0;
    let last = 0;
    const st = (): GameState => (gf > ga ? "leading" : gf < ga ? "trailing" : "level");
    let anyGoal = false;
    for (const e of list) {
      const t = clock(e)!;
      acc[st()].minutes += (t - last) / 60;
      last = t;
      const s = acc[st()];
      if (ownShotIds.has(e.id)) {
        s.shotsFor++;
        s.xgFor += xg.get(e.id) ?? 0;
      } else if (oppShotIds.has(e.id)) s.goalsAgainst++;
      else if (isOwn(e) && isBallLoss(e)) s.losses++;
      // The score changes AFTER the goal event itself is counted.
      if (ownShotIds.has(e.id) && isGoalEvent(e)) {
        gf++;
        anyGoal = true;
      } else if (oppShotIds.has(e.id)) {
        ga++;
        anyGoal = true;
      }
    }
    acc[st()].minutes += (end - last) / 60;
    if (anyGoal) matchesWithGoals++;
  }
  const per10 = (n: number, m: number) => (m >= 10 ? round((n / m) * 10) : null);
  const states: GameStateRow[] = (["leading", "level", "trailing"] as GameState[]).map((s) => {
    const a = acc[s];
    return {
      state: s,
      label: STATE_LABEL[s],
      minutes: Math.round(a.minutes),
      shotsFor: a.shotsFor,
      xgFor: round(a.xgFor),
      goalsAgainst: a.goalsAgainst,
      losses: a.losses,
      shotsForPer10: per10(a.shotsFor, a.minutes),
      xgForPer10: per10(a.xgFor, a.minutes),
      goalsAgainstPer10: per10(a.goalsAgainst, a.minutes),
      lossesPer10: per10(a.losses, a.minutes),
    };
  });

  return { bins, untimed, states, matchesWithGoals };
}

// ---------------- 3. flank balance (own team only) ----------------

export interface FlankRow {
  channel: ChannelKey;
  label: string;
  /** Our shots + touches into the final third starting in this lane. */
  attacks: number;
  shots: number;
  losses: number;
  /** Losses in our own half — the dangerous ones. */
  ownHalfLosses: number;
}

export interface FlankBalance {
  rows: FlankRow[];
  withoutLocation: number;
}

export function analyseFlankBalance(events: readonly FlowEvent[]): FlankBalance {
  const rows = new Map<ChannelKey, FlankRow>(
    CHANNELS.map((c) => [
      c.key,
      { channel: c.key, label: c.label, attacks: 0, shots: 0, losses: 0, ownHalfLosses: 0 },
    ]),
  );
  const own = events.filter(isOwn);
  const shotIds = new Set(
    shotsWithXG(own.filter(isShotRow) as unknown as XgEvent[]).map(
      (s) => (s.event as unknown as FlowEvent).id,
    ),
  );
  let withoutLocation = 0;
  for (const e of own) {
    const isShot = shotIds.has(e.id);
    const loss = isBallLoss(e);
    // Final-third entry: action ending in the final third from outside it.
    const entry =
      !isShot &&
      !loss &&
      e.x_start != null &&
      e.x_end != null &&
      e.y_end != null &&
      e.x_start < 66.67 &&
      e.x_end >= 66.67;
    if (!isShot && !loss && !entry) continue;
    const y = entry ? e.y_end : e.y_start;
    if (y == null || (!entry && e.x_start == null)) {
      withoutLocation++;
      continue;
    }
    const r = rows.get(channelOfY(y).key)!;
    if (isShot) {
      r.shots++;
      r.attacks++;
    } else if (entry) r.attacks++;
    else {
      r.losses++;
      if ((e.x_start ?? 100) < 50) r.ownHalfLosses++;
    }
  }
  return { rows: [...rows.values()], withoutLocation };
}

// ---------------- 4. set-piece follow-up ----------------

export const SET_PIECE_FOLLOW_SECONDS = 10;

export interface DeliveryPoint {
  id: string;
  x: number;
  y: number;
  kind: "corner" | "free_kick";
  /** A shot by the attacking side within the follow-up window. */
  ledToShot: boolean;
  ledToGoal: boolean;
}

export interface SetPieceFollowUp {
  forTaken: number;
  forShots: number;
  forGoals: number;
  againstTaken: number;
  againstShots: number;
  againstGoals: number;
  deliveries: DeliveryPoint[];
  withoutDelivery: number;
  untimed: number;
}

const DELIVERY_TYPES = new Set(["corner_won", "corner_conceded", "free_kick"]);

/** Who takes it: corner_conceded is the opponent's corner tagged from our side. */
const takenByUs = (e: FlowEvent) => e.event_type !== "corner_conceded" && isOwn(e);

export function analyseSetPieceFollowUp(events: readonly FlowEvent[]): SetPieceFollowUp {
  const out: SetPieceFollowUp = {
    forTaken: 0,
    forShots: 0,
    forGoals: 0,
    againstTaken: 0,
    againstShots: 0,
    againstGoals: 0,
    deliveries: [],
    withoutDelivery: 0,
    untimed: 0,
  };
  const byMatch = new Map<string, FlowEvent[]>();
  for (const e of events) {
    const l = byMatch.get(e.match_id);
    if (l) l.push(e);
    else byMatch.set(e.match_id, [e]);
  }
  for (const list of byMatch.values()) {
    const shotIds = new Set(
      shotsWithXG(list.filter(isShotRow) as unknown as XgEvent[]).map(
        (s) => (s.event as unknown as FlowEvent).id,
      ),
    );
    const shots = list.filter(
      (e) => (shotIds.has(e.id) || isConceded(e)) && clock(e) != null,
    );
    for (const sp of list) {
      if (!DELIVERY_TYPES.has(sp.event_type)) continue;
      const own = takenByUs(sp);
      // A direct free-kick shot is tagged as a shot, not a delivery.
      const t = clock(sp);
      if (own) out.forTaken++;
      else out.againstTaken++;
      if (t == null) {
        out.untimed++;
        continue;
      }
      const follow = shots.filter(
        (s) =>
          !isConceded(s) === own &&
          s.period === sp.period &&
          clock(s)! >= t &&
          clock(s)! - t <= SET_PIECE_FOLLOW_SECONDS,
      );
      const shot = follow.length > 0;
      const goal = follow.some((f) => isGoalEvent(f) || isConceded(f));
      if (own) {
        if (shot) out.forShots++;
        if (goal) out.forGoals++;
        if (sp.x_end != null && sp.y_end != null) {
          out.deliveries.push({
            id: sp.id,
            x: sp.x_end,
            y: sp.y_end,
            kind: sp.event_type === "free_kick" ? "free_kick" : "corner",
            ledToShot: shot,
            ledToGoal: goal,
          });
        } else out.withoutDelivery++;
      } else {
        if (shot) out.againstShots++;
        if (goal) out.againstGoals++;
      }
    }
  }
  return out;
}

// ---------------- 5. set-piece contributors ----------------

export interface SetPieceContributor {
  playerId: string;
  /** Corners / free kicks this player delivered. */
  corners: number;
  freeKicks: number;
  /** Deliveries whose tagged target is inside the opponent box. */
  intoBox: number;
  /** Deliveries followed by our shot / goal within the follow-up window. */
  shotsCreated: number;
  goalsCreated: number;
  /** Shots this player took from a set piece (window or tagged phase). */
  shots: number;
  goals: number;
  headers: number;
  xg: number;
  /** Own second balls won within the window after our delivery. */
  secondBallsWon: number;
  secondBallsLost: number;
}

const SP_PHASES = new Set(["corner", "free_kick"]);
const inOppBox = (x: number, y: number) => x >= 83 && y >= 21.1 && y <= 78.9;

/**
 * Who delivers, who shoots and who wins second balls from our corners and
 * free kicks. Uses the same delivery set and follow-up window as
 * analyseSetPieceFollowUp, so both views count identically.
 */
export function analyseSetPieceContributors(events: readonly FlowEvent[]): SetPieceContributor[] {
  const rows = new Map<string, SetPieceContributor>();
  const get = (id: string) => {
    let r = rows.get(id);
    if (!r) {
      r = { playerId: id, corners: 0, freeKicks: 0, intoBox: 0, shotsCreated: 0, goalsCreated: 0, shots: 0, goals: 0, headers: 0, xg: 0, secondBallsWon: 0, secondBallsLost: 0 };
      rows.set(id, r);
    }
    return r;
  };
  const byMatch = new Map<string, FlowEvent[]>();
  for (const e of events) {
    const l = byMatch.get(e.match_id);
    if (l) l.push(e);
    else byMatch.set(e.match_id, [e]);
  }
  for (const list of byMatch.values()) {
    const xg = xgById(list.filter((e) => isOwn(e) && isShotRow(e)));
    const shots = list.filter((e) => xg.has(e.id));
    const seconds = list.filter((e) => isOwn(e) && e.event_type === "second_ball" && clock(e) != null);
    const spShots = new Set<string>();
    const spSeconds = new Set<string>();
    for (const sp of list) {
      if (!DELIVERY_TYPES.has(sp.event_type) || !takenByUs(sp)) continue;
      const taker = sp.player_id ? get(sp.player_id) : null;
      if (taker) {
        if (sp.event_type === "free_kick") taker.freeKicks++;
        else taker.corners++;
        if (sp.x_end != null && sp.y_end != null && inOppBox(sp.x_end, sp.y_end)) taker.intoBox++;
      }
      const t = clock(sp);
      if (t == null) continue;
      const within = (e: FlowEvent) =>
        e.period === sp.period && clock(e)! >= t && clock(e)! - t <= SET_PIECE_FOLLOW_SECONDS;
      const follow = shots.filter((s) => clock(s) != null && within(s));
      for (const s of follow) spShots.add(s.id);
      for (const b of seconds.filter(within)) spSeconds.add(b.id);
      if (taker && follow.length > 0) taker.shotsCreated++;
      if (taker && follow.some(isGoalEvent)) taker.goalsCreated++;
    }
    for (const s of shots) if (s.set_piece && SP_PHASES.has(s.set_piece)) spShots.add(s.id);
    for (const s of shots) {
      if (!spShots.has(s.id) || !s.player_id) continue;
      const r = get(s.player_id);
      r.shots++;
      if (isGoalEvent(s)) r.goals++;
      if (s.body_part === "head") r.headers++;
      r.xg += xg.get(s.id) ?? 0;
    }
    for (const b of seconds) {
      if (!spSeconds.has(b.id) || !b.player_id) continue;
      const r = get(b.player_id);
      if (b.outcome === "successful") r.secondBallsWon++;
      else if (b.outcome === "unsuccessful") r.secondBallsLost++;
    }
  }
  return [...rows.values()]
    .map((r) => ({ ...r, xg: Math.round(r.xg * 100) / 100 }))
    .sort((a, b) => b.goals + b.goalsCreated - (a.goals + a.goalsCreated) || b.shotsCreated + b.shots - (a.shotsCreated + a.shots) || b.intoBox - a.intoBox);
}

// ---------------- 6. set-piece threat (shots for, goals against) ----------------

/** Minimal event copy so a view can open the canonical video clip. */
export interface SetPieceClip {
  id: string; event_type: string; outcome: string; minute: number; second: number;
  period?: string; side: string | null; player_id: string | null; related_player_id: string | null;
  possession_id: string | null; clock_ms: number | null; video_source_id: string | null;
  video_start_ms: number | null; video_end_ms: number | null;
}

export const clipOf = (e: FlowEvent): SetPieceClip => {
  const r = e as FlowEvent & Record<string, unknown>;
  const n = (v: unknown) => (typeof v === "number" ? v : null);
  const s = (v: unknown) => (typeof v === "string" ? v : null);
  return {
    id: e.id, event_type: e.event_type, outcome: e.outcome, minute: e.minute ?? 0, second: e.second ?? 0,
    period: e.period ?? undefined, side: e.side ?? null, player_id: e.player_id ?? null,
    related_player_id: s(r["related_player_id"]), possession_id: s(r["possession_id"]),
    clock_ms: n(r["clock_ms"]), video_source_id: s(r["video_source_id"]),
    video_start_ms: n(r["video_start_ms"]), video_end_ms: n(r["video_end_ms"]),
  };
};

export interface SetPieceShotPoint {
  id: string; matchId: string; playerId: string | null; minute: number | null;
  x: number; y: number; goal: boolean; header: boolean; xg: number | null;
  phase: "corner" | "free_kick"; clip: SetPieceClip;
  /** Our delivery it followed within the follow-up window; null when linked only by tag. */
  deliveryId: string | null;
  /** Canonical shot result; "unknown" when the outcome was never tagged. */
  result: "goal" | "on_target" | "blocked" | "off_target" | "unknown";
}

export interface SetPieceGoalAgainst {
  id: string; matchId: string; minute: number | null;
  phase: "corner" | "free_kick";
  /** The opponent delivery it followed, when linked by the follow-up window. */
  deliveryId: string | null;
  /** How long after the delivery, seconds (null when linked only by tag). */
  secondsAfter: number | null;
  clip: SetPieceClip;
}

export interface SetPieceThreat {
  shots: SetPieceShotPoint[];
  shotsWithoutLocation: number;
  goalsAgainst: SetPieceGoalAgainst[];
}

/**
 * Our set-piece shots (followed one of our corners/free kicks within the
 * follow-up window, or tagged with that phase) and goals we conceded after an
 * opponent corner/free kick. Same delivery set and window as the follow-up.
 */
export function analyseSetPieceThreat(events: readonly FlowEvent[]): SetPieceThreat {
  const out: SetPieceThreat = { shots: [], shotsWithoutLocation: 0, goalsAgainst: [] };
  const byMatch = new Map<string, FlowEvent[]>();
  for (const e of events) {
    const l = byMatch.get(e.match_id);
    if (l) l.push(e);
    else byMatch.set(e.match_id, [e]);
  }
  for (const list of byMatch.values()) {
    const xg = xgById(list.filter((e) => isOwn(e) && isShotRow(e)));
    const shots = list.filter((e) => xg.has(e.id));
    const conceded = list.filter(isConceded);
    const phase = new Map<string, "corner" | "free_kick">();
    const shotLink = new Map<string, string>();
    const goalLink = new Map<string, { sp: FlowEvent; dt: number }>();
    for (const sp of list) {
      if (!DELIVERY_TYPES.has(sp.event_type)) continue;
      const t = clock(sp);
      if (t == null) continue;
      const kind = sp.event_type === "free_kick" ? "free_kick" : "corner";
      const within = (e: FlowEvent) => {
        const c = clock(e);
        return c != null && e.period === sp.period && c >= t && c - t <= SET_PIECE_FOLLOW_SECONDS;
      };
      if (takenByUs(sp)) {
        for (const s of shots.filter(within)) if (!phase.has(s.id)) { phase.set(s.id, kind); shotLink.set(s.id, sp.id); }
      } else {
        for (const g of conceded.filter(within)) if (!goalLink.has(g.id)) goalLink.set(g.id, { sp, dt: clock(g)! - t });
      }
    }
    for (const s of shots) {
      const p = phase.get(s.id) ?? (s.set_piece === "corner" || s.set_piece === "free_kick" ? s.set_piece : null);
      if (!p) continue;
      if (s.x_start == null || s.y_start == null) { out.shotsWithoutLocation++; continue; }
      out.shots.push({
        id: s.id, matchId: s.match_id, playerId: s.player_id ?? null, minute: s.minute ?? null,
        x: s.x_start, y: s.y_start, goal: isGoalEvent(s), header: s.body_part === "head",
        xg: xg.get(s.id) ?? null, phase: p, clip: clipOf(s),
        deliveryId: shotLink.get(s.id) ?? null,
        result: isGoalEvent(s) ? "goal" : isShotOnTarget(s) ? "on_target" : isShotBlocked(s) ? "blocked" : isShotOutcomeKnown(s) ? "off_target" : "unknown",
      });
    }
    for (const g of conceded) {
      const link = goalLink.get(g.id);
      const tagged = g.set_piece === "corner" || g.set_piece === "free_kick" ? g.set_piece : null;
      if (!link && !tagged) continue;
      out.goalsAgainst.push({
        id: g.id, matchId: g.match_id, minute: g.minute ?? null,
        phase: link ? (link.sp.event_type === "free_kick" ? "free_kick" : "corner") : tagged!,
        deliveryId: link?.sp.id ?? null, secondsAfter: link ? link.dt : null, clip: clipOf(g),
      });
    }
  }
  return out;
}
