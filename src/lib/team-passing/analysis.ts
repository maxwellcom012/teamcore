// Team passing analysis — one pure aggregation over the events the Team
// Statistics engine already filtered and oriented.
//
// Nothing football-related is re-defined here:
//   * pass family / accuracy denominators → action-taxonomy
//   * pass result meaning                 → outcome-classification
//   * shot identity (a goal tagged beside its shot is one shot) → shot-resolution
//   * progression threshold               → player-analysis metrics
//   * thirds / penalty area / channels    → the shared pitch geometry the maps use
//
// Three kinds of information are kept apart, and the UI shows them apart:
//   TAGGED       — passer, receiver, result, coordinates as recorded.
//   DERIVED      — relationships computed at read time (pass → shot inside the
//                  same tagged possession, average pass-origin positions).
//   UNAVAILABLE  — never guessed. Passes without an end point cannot be placed
//                  in a destination zone, passes without a receiver cannot form
//                  a combination, and passes in matches with no possession
//                  tagging cannot be linked to shots. Each is counted so the
//                  coach sees the size of the gap instead of a wrong number.

import {
  PASS_EVENT_TYPES,
  isPassEvent,
  ratioTotals,
  type RatioTotals,
} from "@/lib/matches/action-taxonomy";
import {
  isGoalEvent,
  isShotAttempt,
  isSuccessOutcome,
} from "@/lib/matches/outcome-classification";
import { resolveShotAttempts } from "@/lib/matches/shot-resolution";
import { isProgressivePass } from "@/lib/player-analysis/core/metrics";
import {
  BOX_X,
  BOX_Y_MAX,
  BOX_Y_MIN,
  FINAL_THIRD_X,
} from "@/components/matches/maps/map-engine/pitch-geometry";
import { CHANNELS, channelOfY, type ChannelKey } from "@/components/matches/maps/map-engine/channels";
import { ZONE_COUNT, zoneOf } from "./zones";

/** Minimum forward/backward movement before a pass counts as either. */
export const DIRECTION_TOLERANCE = 2.5;

export interface PassAnalysisEvent {
  id: string;
  match_id: string;
  event_type: string;
  outcome: string;
  side: string;
  player_id: string | null;
  related_player_id?: string | null;
  possession_id?: string | null;
  minute?: number | null;
  second?: number | null;
  parent_event_id?: string | null;
  x_start?: number | null;
  y_start?: number | null;
  x_end?: number | null;
  y_end?: number | null;
}

export interface PassTypeBreakdown {
  type: string;
  label: string;
  totals: RatioTotals;
}

export interface ZoneCell {
  zone: number;
  attempts: number;
  completed: number;
  accuracy: number | null;
}

export interface ZoneMatrixCell {
  from: number;
  to: number;
  count: number;
}

export interface ChannelBreakdown {
  channel: ChannelKey;
  label: string;
  color: string;
  attempts: number;
  completed: number;
  accuracy: number | null;
}

export interface DirectionBreakdown {
  forward: number;
  sideways: number;
  backward: number;
  /** Passes with no tagged end point — direction cannot be known. */
  unmeasurable: number;
}

export interface PassCombination {
  from: string;
  to: string;
  count: number;
  completed: number;
}

export interface NetworkNode {
  playerId: string;
  /** DERIVED average origin of that player's passes — a visual aid only. */
  x: number;
  y: number;
  passes: number;
  received: number;
}

export interface PhaseTotals {
  label: string;
  attempts: number;
  completed: number;
  accuracy: number | null;
}

export interface ShotLinkTotals {
  /** Passes inside a tagged possession that later produced a shot. */
  passesToShot: number;
  passesToGoal: number;
  /** Tagged assists — a fact, not a derivation. */
  assists: number;
  /** Passes we could test, i.e. those in matches with possession tagging. */
  linkable: number;
  /** Passes with no possession tagging: relationship unavailable. */
  unlinkable: number;
}

export interface PassingCoverage {
  passes: number;
  withStart: number;
  withEnd: number;
  withReceiver: number;
  withPossession: number;
  undecided: number;
}

/** Zonal pass flow: where completed passes from each origin zone go on average. */
export interface ZoneFlow {
  zone: number;
  /** All passes played from the zone (with a start point). */
  attempts: number;
  accuracy: number | null;
  /** Completed passes with both ends tagged — the basis of the arrow. */
  measured: number;
  /** Mean displacement of those passes, normalized units. */
  dx: number;
  dy: number;
  /** Share of measured passes that moved forward. */
  forwardShare: number | null;
}

export type DangerousKind = "box" | "final_third" | "progressive";

/** Pass sonar: 8 direction sectors per zone (0 = straight towards goal, clockwise in 45° steps). */
export const SONAR_SECTORS = 8;
export interface SonarSector {
  attempts: number;
  completed: number;
}
export interface ZoneSonar {
  zone: number;
  /** Passes from the zone with both ends tagged (any result). */
  measured: number;
  sectors: SonarSector[];
}

export type BoxEntryKind = "through_ball" | "cross" | "cutback" | "pass";
export type BoxEntryResult = "shot" | "completed" | "lost";
/** A pass that started outside the box and ended inside it, drawn exactly as tagged. */
export interface BoxEntry {
  id: string;
  playerId: string | null;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  kind: BoxEntryKind;
  result: BoxEntryResult;
}

/** Cutback: played from the byline strip (x ≥ this) backwards into the box. */
export const CUTBACK_MIN_X = 94;

export function sonarSectorOf(dx: number, dy: number): number {
  // angle 0 = +x (towards goal); y grows towards our right flank.
  const a = Math.atan2(dy, dx);
  const step = (2 * Math.PI) / SONAR_SECTORS;
  return ((Math.round(a / step) % SONAR_SECTORS) + SONAR_SECTORS) % SONAR_SECTORS;
}

/** Canonical pass sonar over already-oriented own-team passes (both ends tagged). */
export function buildZoneSonar(
  passes: ReadonlyArray<{
    x_start?: number | null;
    y_start?: number | null;
    x_end?: number | null;
    y_end?: number | null;
    event_type: string;
    outcome?: string | null;
  }>,
): ZoneSonar[] {
  const sonar: ZoneSonar[] = Array.from({ length: ZONE_COUNT }, (_, zone) => ({
    zone,
    measured: 0,
    sectors: Array.from({ length: SONAR_SECTORS }, () => ({ attempts: 0, completed: 0 })),
  }));
  for (const p of passes) {
    if (p.x_start == null || p.y_start == null || p.x_end == null || p.y_end == null) continue;
    const from = zoneOf(p.x_start, p.y_start);
    if (!from) continue;
    const z = sonar[from.index]!;
    const sec = z.sectors[sonarSectorOf(p.x_end - p.x_start, p.y_end - p.y_start)]!;
    z.measured += 1;
    sec.attempts += 1;
    if (isSuccessOutcome(p as Parameters<typeof isSuccessOutcome>[0])) sec.completed += 1;
  }
  return sonar;
}

export function boxEntryKindOf(eventType: string, x1: number, x2: number): BoxEntryKind {
  if (x1 >= CUTBACK_MIN_X && x2 < x1) return "cutback";
  if (eventType === "through_ball") return "through_ball";
  if (eventType === "cross") return "cross";
  return "pass";
}

export interface DangerousPass {
  id: string;
  playerId: string | null;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  kind: DangerousKind;
}

export interface PlayerPassingRow {
  playerId: string;
  attempts: number;
  completed: number;
  accuracy: number | null;
  progressive: number;
  finalThirdEntries: number;
  boxEntries: number;
  keyPasses: number;
  received: number;
}

export interface TeamPassingAnalysis {
  flow: ZoneFlow[];
  sonar: ZoneSonar[];
  boxEntries: { entries: BoxEntry[]; unmeasurable: number; unlinkable: number };
  dangerous: DangerousPass[];
  players: PlayerPassingRow[];
  matches: number;
  volume: RatioTotals;
  byType: PassTypeBreakdown[];
  zones: ZoneCell[];
  matrix: ZoneMatrixCell[];
  matrixMax: number;
  channels: ChannelBreakdown[];
  direction: DirectionBreakdown;
  progression: {
    measurable: number;
    progressive: number;
    share: number | null;
    unmeasurable: number;
  };
  phases: {
    buildUp: PhaseTotals;
    middle: PhaseTotals;
    finalThird: PhaseTotals;
    finalThirdEntries: number;
    boxEntries: number;
    passesIntoBox: number;
  };
  combinations: PassCombination[];
  network: { nodes: NetworkNode[]; edges: PassCombination[] };
  shotLinks: ShotLinkTotals;
  coverage: PassingCoverage;
}

const TYPE_LABEL: Record<string, string> = {
  pass: "Passes",
  pass_key: "Key Passes",
  cross: "Crosses",
  through_ball: "Through Balls",
  long_ball: "Long Passes",
};

const isOwn = (e: PassAnalysisEvent) => e.side !== "opponent";
const timeOf = (e: PassAnalysisEvent) => (e.minute ?? 0) * 60 + (e.second ?? 0);

function totalsOf(events: readonly PassAnalysisEvent[]): PhaseTotals & { label: string } {
  const t = ratioTotals(events);
  return { label: "", attempts: t.attempts, completed: t.successful, accuracy: t.accuracy };
}

function accuracy(completed: number, attempts: number): number | null {
  return attempts > 0 ? (completed * 100) / attempts : null;
}

export function analyseTeamPassing(
  events: readonly PassAnalysisEvent[],
  matches: number,
): TeamPassingAnalysis {
  const passes = events.filter((e) => isOwn(e) && isPassEvent(e));

  // ---------- volume, types ----------
  const volume = ratioTotals(passes);
  const byType: PassTypeBreakdown[] = PASS_EVENT_TYPES.map((type) => ({
    type,
    label: TYPE_LABEL[type] ?? type,
    totals: ratioTotals(passes.filter((e) => e.event_type === type)),
  }));

  // ---------- zones: completion where the pass was PLAYED FROM ----------
  const zoneAcc = Array.from({ length: ZONE_COUNT }, (_, i) => ({
    zone: i,
    attempts: 0,
    completed: 0,
    accuracy: null as number | null,
  }));
  const matrixCounts = new Map<string, number>();
  let matrixMax = 0;

  for (const p of passes) {
    const from = zoneOf(p.x_start, p.y_start);
    if (from) {
      const cell = zoneAcc[from.index]!;
      cell.attempts += 1;
      if (isSuccessOutcome(p)) cell.completed += 1;
    }
    // The matrix only shows journeys that were actually tagged at both ends,
    // and only for completed passes — a destination zone for a pass that never
    // arrived would be fiction.
    const to = zoneOf(p.x_end, p.y_end);
    if (from && to && isSuccessOutcome(p)) {
      const key = `${from.index}|${to.index}`;
      const next = (matrixCounts.get(key) ?? 0) + 1;
      matrixCounts.set(key, next);
      if (next > matrixMax) matrixMax = next;
    }
  }
  for (const c of zoneAcc) c.accuracy = accuracy(c.completed, c.attempts);
  const matrix: ZoneMatrixCell[] = [...matrixCounts.entries()].map(([key, count]) => {
    const [from, to] = key.split("|");
    return { from: Number(from), to: Number(to), count };
  });

  // ---------- channels (origin lane) ----------
  const channels: ChannelBreakdown[] = CHANNELS.map((c) => {
    const inLane = passes.filter(
      (p) => p.y_start != null && channelOfY(p.y_start).key === c.key,
    );
    const t = ratioTotals(inLane);
    return {
      channel: c.key,
      label: c.label,
      color: c.color,
      attempts: t.attempts,
      completed: t.successful,
      accuracy: t.accuracy,
    };
  });

  // ---------- direction & progression ----------
  const direction: DirectionBreakdown = {
    forward: 0,
    sideways: 0,
    backward: 0,
    unmeasurable: 0,
  };
  let measurable = 0;
  let progressive = 0;
  for (const p of passes) {
    if (p.x_start == null || p.x_end == null) {
      direction.unmeasurable += 1;
      continue;
    }
    const dx = p.x_end - p.x_start;
    if (dx > DIRECTION_TOLERANCE) direction.forward += 1;
    else if (dx < -DIRECTION_TOLERANCE) direction.backward += 1;
    else direction.sideways += 1;

    if (isSuccessOutcome(p)) {
      measurable += 1;
      if (isProgressivePass(p.x_start, p.y_start, p.x_end, p.y_end)) progressive += 1;
    }
  }

  // ---------- phases ----------
  const inOwnThird = passes.filter((p) => p.x_start != null && p.x_start < FINAL_THIRD_X / 2);
  const inMiddle = passes.filter(
    (p) => p.x_start != null && p.x_start >= FINAL_THIRD_X / 2 && p.x_start < FINAL_THIRD_X,
  );
  const inFinalThird = passes.filter((p) => p.x_start != null && p.x_start >= FINAL_THIRD_X);

  const completedWithEnds = passes.filter(
    (p) => isSuccessOutcome(p) && p.x_start != null && p.x_end != null && p.y_end != null,
  );
  const finalThirdEntries = completedWithEnds.filter(
    (p) => p.x_start! < FINAL_THIRD_X && p.x_end! >= FINAL_THIRD_X,
  ).length;
  const intoBox = completedWithEnds.filter(
    (p) => p.x_end! >= BOX_X && p.y_end! >= BOX_Y_MIN && p.y_end! <= BOX_Y_MAX,
  );
  const boxEntries = intoBox.filter(
    (p) => !(p.x_start! >= BOX_X && p.y_start != null && p.y_start >= BOX_Y_MIN && p.y_start <= BOX_Y_MAX),
  ).length;

  // ---------- zonal flow + dangerous passes + per-player ----------
  const flowAcc = Array.from({ length: ZONE_COUNT }, () => ({ n: 0, dx: 0, dy: 0, fwd: 0 }));
  const dangerous: DangerousPass[] = [];
  const perPlayer = new Map<string, PlayerPassingRow>();
  const rowOf = (id: string) => {
    let r = perPlayer.get(id);
    if (!r) {
      r = {
        playerId: id,
        attempts: 0,
        completed: 0,
        accuracy: null,
        progressive: 0,
        finalThirdEntries: 0,
        boxEntries: 0,
        keyPasses: 0,
        received: 0,
      };
      perPlayer.set(id, r);
    }
    return r;
  };
  const inBox = (x: number, y: number | null | undefined) =>
    x >= BOX_X && y != null && y >= BOX_Y_MIN && y <= BOX_Y_MAX;
  const decidedByPlayer = new Map<string, PassAnalysisEvent[]>();
  for (const p of passes) {
    if (!p.player_id) continue;
    const r = rowOf(p.player_id);
    r.attempts += 1;
    if (p.event_type === "pass_key") r.keyPasses += 1;
    const l = decidedByPlayer.get(p.player_id) ?? [];
    l.push(p);
    decidedByPlayer.set(p.player_id, l);
  }
  for (const [id, list] of decidedByPlayer) {
    const t = ratioTotals(list);
    const r = rowOf(id);
    r.completed = t.successful;
    r.accuracy = t.accuracy;
  }
  for (const p of completedWithEnds) {
    if (p.y_start == null) continue;
    const from = zoneOf(p.x_start, p.y_start);
    const dx = p.x_end! - p.x_start!;
    const dy = p.y_end! - p.y_start;
    if (from) {
      const f = flowAcc[from.index]!;
      f.n += 1;
      f.dx += dx;
      f.dy += dy;
      if (dx > DIRECTION_TOLERANCE) f.fwd += 1;
    }
    const box = inBox(p.x_end!, p.y_end) && !inBox(p.x_start!, p.y_start);
    const ft = p.x_start! < FINAL_THIRD_X && p.x_end! >= FINAL_THIRD_X;
    const prog = isProgressivePass(p.x_start!, p.y_start, p.x_end!, p.y_end);
    const kind: DangerousKind | null = box ? "box" : ft ? "final_third" : prog ? "progressive" : null;
    if (p.player_id) {
      const r = rowOf(p.player_id);
      if (prog) r.progressive += 1;
      if (ft) r.finalThirdEntries += 1;
      if (box) r.boxEntries += 1;
    }
    if (kind) {
      dangerous.push({
        id: p.id,
        playerId: p.player_id,
        x1: p.x_start!,
        y1: p.y_start,
        x2: p.x_end!,
        y2: p.y_end!,
        kind,
      });
    }
  }
  const sonar = buildZoneSonar(passes);
  const flow: ZoneFlow[] = flowAcc.map((f, i) => ({
    zone: i,
    attempts: zoneAcc[i]!.attempts,
    accuracy: zoneAcc[i]!.accuracy,
    measured: f.n,
    dx: f.n ? f.dx / f.n : 0,
    dy: f.n ? f.dy / f.n : 0,
    forwardShare: f.n ? (f.fwd * 100) / f.n : null,
  }));

  const phase = (label: string, list: readonly PassAnalysisEvent[]): PhaseTotals => ({
    ...totalsOf(list),
    label,
  });

  // ---------- combinations (tagged receiver only) ----------
  const comboMap = new Map<string, PassCombination>();
  const played = new Map<string, number>();
  const received = new Map<string, number>();
  const originSum = new Map<string, { x: number; y: number; n: number }>();

  for (const p of passes) {
    if (p.player_id) {
      played.set(p.player_id, (played.get(p.player_id) ?? 0) + 1);
      if (p.x_start != null && p.y_start != null) {
        const acc = originSum.get(p.player_id) ?? { x: 0, y: 0, n: 0 };
        acc.x += p.x_start;
        acc.y += p.y_start;
        acc.n += 1;
        originSum.set(p.player_id, acc);
      }
    }
    if (!p.player_id || !p.related_player_id || p.player_id === p.related_player_id) continue;
    received.set(p.related_player_id, (received.get(p.related_player_id) ?? 0) + 1);
    const key = `${p.player_id}|${p.related_player_id}`;
    const entry =
      comboMap.get(key) ?? { from: p.player_id, to: p.related_player_id, count: 0, completed: 0 };
    entry.count += 1;
    if (isSuccessOutcome(p)) entry.completed += 1;
    comboMap.set(key, entry);
  }
  for (const [id, n] of received) if (perPlayer.has(id)) rowOf(id).received = n;
  const combinations = [...comboMap.values()].sort((a, b) => b.count - a.count);

  const nodes: NetworkNode[] = [...originSum.entries()]
    .map(([playerId, acc]) => ({
      playerId,
      x: acc.x / acc.n,
      y: acc.y / acc.n,
      passes: played.get(playerId) ?? acc.n,
      received: received.get(playerId) ?? 0,
    }))
    .sort((a, b) => b.passes - a.passes);

  // ---------- pass → shot, using the tagged possession only ----------
  const shots = resolveShotAttempts(
    events.filter((e) => isOwn(e) && isShotAttempt(e)) as never,
  ) as unknown as PassAnalysisEvent[];
  const shotByPossession = new Map<string, { time: number; goal: boolean }[]>();
  for (const s of shots) {
    if (!s.possession_id) continue;
    const key = `${s.match_id}|${s.possession_id}`;
    const list = shotByPossession.get(key) ?? [];
    list.push({ time: timeOf(s), goal: isGoalEvent(s) });
    shotByPossession.set(key, list);
  }

  let passesToShot = 0;
  let passesToGoal = 0;
  let linkable = 0;
  for (const p of passes) {
    if (!p.possession_id) continue;
    linkable += 1;
    const list = shotByPossession.get(`${p.match_id}|${p.possession_id}`);
    if (!list) continue;
    const after = list.filter((s) => s.time >= timeOf(p));
    if (after.length === 0) continue;
    passesToShot += 1;
    if (after.some((s) => s.goal)) passesToGoal += 1;
  }

  const shotLinks: ShotLinkTotals = {
    passesToShot,
    passesToGoal,
    assists: events.filter((e) => isOwn(e) && e.event_type === "assist").length,
    linkable,
    unlinkable: passes.length - linkable,
  };

  const entryList: BoxEntry[] = [];
  let entryUnlinkable = 0;
  for (const p of passes) {
    if (p.x_start == null || p.y_start == null || p.x_end == null || p.y_end == null) continue;
    if (!inBox(p.x_end, p.y_end) || inBox(p.x_start, p.y_start)) continue;
    const ok = isSuccessOutcome(p);
    let shot = false;
    if (ok && p.possession_id) {
      const list = shotByPossession.get(`${p.match_id}|${p.possession_id}`);
      shot = !!list?.some((s) => s.time >= timeOf(p));
    } else if (ok) entryUnlinkable += 1;
    entryList.push({
      id: p.id,
      playerId: p.player_id,
      x1: p.x_start,
      y1: p.y_start,
      x2: p.x_end,
      y2: p.y_end,
      kind: boxEntryKindOf(p.event_type, p.x_start, p.x_end),
      result: !ok ? "lost" : shot ? "shot" : "completed",
    });
  }
  const unmeasurableEntries = passes.filter(
    (p) => p.x_start != null && p.y_start != null && (p.x_end == null || p.y_end == null) && p.x_start >= FINAL_THIRD_X,
  ).length;

  const coverage: PassingCoverage = {
    passes: passes.length,
    withStart: passes.filter((p) => p.x_start != null && p.y_start != null).length,
    withEnd: passes.filter((p) => p.x_end != null && p.y_end != null).length,
    withReceiver: passes.filter((p) => p.related_player_id).length,
    withPossession: linkable,
    undecided: volume.attempts - volume.decided,
  };

  return {
    flow,
    sonar,
    boxEntries: { entries: entryList, unmeasurable: unmeasurableEntries, unlinkable: entryUnlinkable },
    dangerous,
    players: [...perPlayer.values()].sort((a, b) => b.attempts - a.attempts),
    matches,
    volume,
    byType,
    zones: zoneAcc,
    matrix,
    matrixMax,
    channels,
    direction,
    progression: {
      measurable,
      progressive,
      share: accuracy(progressive, measurable),
      unmeasurable: passes.filter((p) => isSuccessOutcome(p) && (p.x_start == null || p.x_end == null))
        .length,
    },
    phases: {
      buildUp: phase("Own Third (Build-up)", inOwnThird),
      middle: phase("Middle Third", inMiddle),
      finalThird: phase("Final Third", inFinalThird),
      finalThirdEntries,
      boxEntries,
      passesIntoBox: intoBox.length,
    },
    combinations,
    network: { nodes, edges: combinations.slice(0, 24) },
    shotLinks,
    coverage,
  };
}
