// Team Defensive Analysis — Phase 8.6.
//
// Own-team only. Opponent possession is out of scope: the opponent appears
// solely as a situation against us (a conceded goal), described as OUR
// defensive failure.
//
// Nothing is re-defined here. Recovery identity (a won tackle and the
// `turnover_won` describing the same moment count once), defensive families,
// success meaning, thirds/channels and concession metadata all come from the
// shared layers:
//   * action-taxonomy        — families, resolveRecoveries, ratioTotals
//   * outcome-classification — success / failure / undecided
//   * channels + geometry    — lanes and thirds on normalized coordinates
//   * conceded-goal          — tagged cause, tagged lane, tagged scorer
//
// Four families of numbers stay apart, and are labelled apart in the UI:
//   VOLUME      — how much defensive work we did.
//   SUCCESS     — how much of the decided work we won.
//   RECOVERY    — where and how we regain the ball.
//   CONCESSION  — goals against us, from tagged information only.
//
// Honesty rules:
//   * A conceded goal with no tagged cause is "Not tagged" — never inferred.
//   * A lane is only called tagged when the tag exists; otherwise it is marked
//     as derived from the origin point, and unknown when there is no point.
//   * Scorer and route are never invented.
//   * Rates exist only where a decided denominator exists.

import {
  isBallLoss,
  isDefensiveAction,
  ratioTotals,
  resolveRecoveries,
  type RatioTotals,
} from "@/lib/matches/action-taxonomy";
import { isSuccessOutcome } from "@/lib/matches/outcome-classification";
import {
  CHANNELS,
  channelOfY,
  type ChannelKey,
} from "@/components/matches/maps/map-engine/channels";
import {
  CONCEDED_GOAL_TYPE,
  CONCESSION_CAUSES,
  readConcededScorer,
  readTaggedCause,
  type ConcessionCause,
} from "@/lib/matches/conceded-goal";
import type { MatchSequence } from "@/lib/sequences";

export interface DefendEvent {
  id: string;
  match_id: string;
  event_type: string;
  outcome: string;
  side: string;
  player_id: string | null;
  minute?: number | null;
  second?: number | null;
  x_start?: number | null;
  y_start?: number | null;
  x_end?: number | null;
  y_end?: number | null;
  metadata?: unknown;
}

/** Third of the pitch, in our attacking orientation (our goal is at x = 0). */
export type DefendThird = "defensive" | "middle" | "attacking";
export const DEFEND_THIRDS: readonly DefendThird[] = ["defensive", "middle", "attacking"];
export const THIRD_LABEL: Record<DefendThird, string> = {
  defensive: "Defensive third",
  middle: "Middle third",
  attacking: "Final third",
};

const THIRD_ONE = 100 / 3;
const THIRD_TWO = 200 / 3;

export function thirdOfX(x: number): DefendThird {
  if (x < THIRD_ONE) return "defensive";
  if (x < THIRD_TWO) return "middle";
  return "attacking";
}

export interface ActionPoint {
  id: string;
  matchId: string;
  playerId: string | null;
  x: number;
  y: number;
  /** null when the result was never tagged. */
  won: boolean | null;
}

export interface ActionFamily {
  key: string;
  label: string;
  /** Volume, success and undecided — one shared calculation. */
  totals: RatioTotals;
  points: ActionPoint[];
  withoutLocation: number;
}

export interface ChannelRow {
  channel: ChannelKey;
  label: string;
  color: string;
  actions: number;
  recoveries: number;
  losses: number;
  concessions: number;
}

export interface ThirdRow {
  third: DefendThird;
  label: string;
  actions: number;
  recoveries: number;
  losses: number;
  /** Recovery share of all located recoveries, 0-100. */
  recoveryShare: number | null;
}

export interface LaneReading {
  channel: ChannelKey | null;
  /** Where the lane came from — a tag, the origin point, or nothing. */
  source: "tagged" | "derived" | "unknown";
}

export interface ConcededGoalRow {
  id: string;
  matchId: string;
  minute: number | null;
  /** null = the goal carries no tagged cause. Never inferred. */
  cause: ConcessionCause | null;
  lane: LaneReading;
  origin: { x: number; y: number } | null;
  finish: { x: number; y: number } | null;
  /** Only when a scorer name was tagged with the goal. */
  scorer: string | null;
}

export interface ConcessionReport {
  goals: number;
  rows: ConcededGoalRow[];
  byCause: { key: string; label: string; color: string; count: number }[];
  causeNotTagged: number;
  withTaggedLane: number;
  withDerivedLane: number;
  laneUnknown: number;
  withOrigin: number;
  withFinish: number;
  scorerTagged: number;
}

export interface RecoveryReport {
  recoveries: number;
  /** Rows collapsed because the same regain was tagged twice. */
  duplicateRows: number;
  withLocation: number;
  points: ActionPoint[];
  byThird: ThirdRow[];
  /** Recoveries in our defensive third, by lane. */
  defensiveThirdByChannel: { channel: ChannelKey; label: string; count: number }[];
  defensiveThird: number;
  middleThird: number;
  attackingThird: number;
}

export interface DefensiveTrendRow {
  matchId: string;
  defensiveActions: number;
  recoveries: number;
  losses: number;
  conceded: number;
  tackleSuccess: number | null;
}

export interface DefendingCoverage {
  ownEvents: number;
  defensiveActions: number;
  actionsWithLocation: number;
  actionsWithoutLocation: number;
  concededGoals: number;
  concededWithCause: number;
}

export interface TeamDefendingAnalysis {
  matches: number;
  /** VOLUME */
  volume: {
    defensiveActions: number;
    tackles: number;
    interceptions: number;
    clearances: number;
    blocks: number;
    duels: number;
    aerials: number;
    losses: number;
    recoveries: number;
  };
  /** SUCCESS — decided outcomes only. */
  families: ActionFamily[];
  allActions: ActionFamily;
  duels: RatioTotals;
  aerials: RatioTotals;
  /** RECOVERY */
  recovery: RecoveryReport;
  losses: { total: number; points: ActionPoint[]; byThird: ThirdRow[] };
  /** CONCESSION */
  concession: ConcessionReport;
  channels: ChannelRow[];
  thirds: ThirdRow[];
  trends: DefensiveTrendRow[];
  coverage: DefendingCoverage;
  /** Newer tagged events, counted exactly as tagged and kept outside every
   *  existing total so historical numbers cannot change. */
  extraEvents: ExtraEventRow[];
  /** Tagged second balls — exact tagged points and outcomes, outside every total. */
  secondBalls: SecondBallReport;
  /** Honest pressing-territory proxies from our own tagged events (not PPDA / Field Tilt). */
  pressing: PressingTerritory;
}

export interface PressingTerritory {
  /** Located recoveries in the opponent half (x >= 50, we attack right). */
  oppHalfRegains: number;
  oppHalfRegainsPerMatch: number | null;
  /** Share of located recoveries won in the opponent half, 0-100. */
  oppHalfRegainShare: number | null;
  /** Located defensive actions in the opponent half. */
  oppHalfDefensiveActions: number;
  oppHalfDefensiveShare: number | null;
  /** Located own events in the final third, and their share of all located own events. */
  finalThirdActions: number;
  locatedActions: number;
  finalThirdActionShare: number | null;
}

export interface SecondBallReport extends ActionFamily {
  /** Located second balls by pitch third, won = tagged successful. */
  byThird: { third: DefendThird; label: string; count: number; won: number; lost: number }[];
}

export interface ExtraEventRow {
  type: string;
  label: string;
  totals: RatioTotals;
}

export const EXTRA_DEFENDING_EVENTS: { type: string; label: string }[] = [
  { type: "error_leading_to_shot", label: "Errors leading to a shot" },
  { type: "penalty_conceded", label: "Penalties conceded" },
  { type: "free_kick_conceded", label: "Free kicks conceded" },
  { type: "second_ball", label: "Second balls" },
  { type: "sweeper_keeper", label: "Sweeper-keeper actions" },
];

const isOwn = (e: DefendEvent) => e.side !== "opponent";
const round2 = (v: number) => Math.round(v * 100) / 100;
const share = (part: number, whole: number): number | null =>
  whole > 0 ? round2((part * 100) / whole) : null;

function pointOf(e: DefendEvent): { x: number; y: number } | null {
  if (e.x_start != null && e.y_start != null) return { x: e.x_start, y: e.y_start };
  if (e.x_end != null && e.y_end != null) return { x: e.x_end, y: e.y_end };
  return null;
}

function toPoints(events: readonly DefendEvent[]): ActionPoint[] {
  const out: ActionPoint[] = [];
  for (const e of events) {
    const p = pointOf(e);
    if (!p) continue;
    out.push({
      id: e.id,
      matchId: e.match_id,
      playerId: e.player_id,
      x: p.x,
      y: p.y,
      won: decided(e),
    });
  }
  return out;
}

/** true won, false lost, null never tagged — mirrors ratioTotals exactly. */
function decided(e: DefendEvent): boolean | null {
  const t = ratioTotals([e]);
  if (t.successful === 1) return true;
  if (t.unsuccessful === 1) return false;
  return null;
}

function family(
  key: string,
  label: string,
  events: readonly DefendEvent[],
): ActionFamily {
  const points = toPoints(events);
  return {
    key,
    label,
    totals: ratioTotals(events),
    points,
    withoutLocation: events.length - points.length,
  };
}

const FAMILY_DEFS: readonly { key: string; label: string; types: readonly string[] }[] = [
  { key: "tackle", label: "Tackles", types: ["tackle"] },
  { key: "interception", label: "Interceptions", types: ["interception"] },
  { key: "clearance", label: "Clearances", types: ["clearance"] },
  { key: "block", label: "Blocks", types: ["block"] },
  { key: "duel", label: "Duels & aerials", types: ["duel", "aerial_duel"] },
];

export function analyseTeamDefending(
  events: readonly DefendEvent[],
  matches: number,
): TeamDefendingAnalysis {
  const own = events.filter(isOwn);

  const defensive = own.filter(isDefensiveAction);
  const losses = own.filter(isBallLoss);
  const recoveries = resolveRecoveries(
    own as unknown as Parameters<typeof resolveRecoveries>[0],
  ) as unknown as DefendEvent[];
  const duplicateRows =
    own.filter((e) => e.event_type === "turnover_won" || e.event_type === "interception").length +
    own.filter((e) => e.event_type === "tackle" && isSuccessOutcome(e)).length -
    recoveries.length;

  const families = FAMILY_DEFS.map((d) =>
    family(d.key, d.label, defensive.filter((e) => d.types.includes(e.event_type))),
  );

  const secondBallFamily = family(
    "second_ball",
    "Second balls",
    own.filter((e) => e.event_type === "second_ball"),
  );
  const secondBalls: SecondBallReport = {
    ...secondBallFamily,
    byThird: DEFEND_THIRDS.map((t) => {
      const pts = secondBallFamily.points.filter((p) => thirdOfX(p.x) === t);
      return {
        third: t,
        label: THIRD_LABEL[t],
        count: pts.length,
        won: pts.filter((p) => p.won === true).length,
        lost: pts.filter((p) => p.won === false).length,
      };
    }),
  };

  // ---------- channels and thirds ----------
  const channelAcc = new Map<
    ChannelKey,
    { actions: number; recoveries: number; losses: number; concessions: number }
  >();
  const bumpChannel = (
    key: ChannelKey,
    field: "actions" | "recoveries" | "losses" | "concessions",
  ) => {
    const row =
      channelAcc.get(key) ?? { actions: 0, recoveries: 0, losses: 0, concessions: 0 };
    row[field]++;
    channelAcc.set(key, row);
  };

  const thirdAcc = new Map<DefendThird, { actions: number; recoveries: number; losses: number }>();
  const bumpThird = (t: DefendThird, field: "actions" | "recoveries" | "losses") => {
    const row = thirdAcc.get(t) ?? { actions: 0, recoveries: 0, losses: 0 };
    row[field]++;
    thirdAcc.set(t, row);
  };

  for (const e of defensive) {
    const p = pointOf(e);
    if (!p) continue;
    bumpChannel(channelOfY(p.y).key, "actions");
    bumpThird(thirdOfX(p.x), "actions");
  }

  const recoveryPoints = toPoints(recoveries);
  const defThirdChannels = new Map<ChannelKey, number>();
  let defThird = 0;
  let midThird = 0;
  let attThird = 0;
  for (const e of recoveries) {
    const p = pointOf(e);
    if (!p) continue;
    const lane = channelOfY(p.y).key;
    const t = thirdOfX(p.x);
    bumpChannel(lane, "recoveries");
    bumpThird(t, "recoveries");
    if (t === "defensive") {
      defThird++;
      defThirdChannels.set(lane, (defThirdChannels.get(lane) ?? 0) + 1);
    } else if (t === "middle") midThird++;
    else attThird++;
  }

  const lossPoints = toPoints(losses);
  for (const e of losses) {
    const p = pointOf(e);
    if (!p) continue;
    bumpChannel(channelOfY(p.y).key, "losses");
    bumpThird(thirdOfX(p.x), "losses");
  }

  // ---------- concessions (tagged information only) ----------
  // A conceded goal is stored on the opponent side by design, so it is read
  // from the full event list rather than the own-team subset.
  const concededEvents = events.filter((e) => e.event_type === CONCEDED_GOAL_TYPE);
  const causeCount = new Map<string, number>();
  let causeNotTagged = 0;
  let taggedLane = 0;
  let derivedLane = 0;
  let unknownLane = 0;
  let withOrigin = 0;
  let withFinish = 0;
  let scorerTagged = 0;

  const concededRows: ConcededGoalRow[] = concededEvents.map((e) => {
    const cause = readTaggedCause(e.metadata);
    if (cause) causeCount.set(cause, (causeCount.get(cause) ?? 0) + 1);
    else causeNotTagged++;

    const meta = (e.metadata ?? {}) as Record<string, unknown>;
    const taggedChannel = typeof meta.channel === "string" ? (meta.channel as ChannelKey) : null;
    const origin =
      e.x_start != null && e.y_start != null ? { x: e.x_start, y: e.y_start } : null;
    const finish = e.x_end != null && e.y_end != null ? { x: e.x_end, y: e.y_end } : null;
    if (origin) withOrigin++;
    if (finish) withFinish++;

    let lane: LaneReading;
    if (taggedChannel && CHANNELS.some((c) => c.key === taggedChannel)) {
      lane = { channel: taggedChannel, source: "tagged" };
      taggedLane++;
    } else if (origin) {
      lane = { channel: channelOfY(origin.y).key, source: "derived" };
      derivedLane++;
    } else {
      lane = { channel: null, source: "unknown" };
      unknownLane++;
    }
    if (lane.channel) bumpChannel(lane.channel, "concessions");

    const scorer = readConcededScorer(e.metadata);
    if (scorer) scorerTagged++;

    return {
      id: e.id,
      matchId: e.match_id,
      minute: e.minute ?? null,
      cause,
      lane,
      origin,
      finish,
      scorer,
    };
  });

  // ---------- per-match trend ----------
  const trendAcc = new Map<
    string,
    { defensiveActions: number; recoveries: number; losses: number; conceded: number; tackles: DefendEvent[] }
  >();
  const trend = (matchId: string) => {
    const row =
      trendAcc.get(matchId) ??
      { defensiveActions: 0, recoveries: 0, losses: 0, conceded: 0, tackles: [] as DefendEvent[] };
    trendAcc.set(matchId, row);
    return row;
  };
  for (const e of defensive) {
    const row = trend(e.match_id);
    row.defensiveActions++;
    if (e.event_type === "tackle") row.tackles.push(e);
  }
  for (const e of recoveries) trend(e.match_id).recoveries++;
  for (const e of losses) trend(e.match_id).losses++;
  for (const e of concededEvents) trend(e.match_id).conceded++;

  const located = defensive.filter((e) => pointOf(e) !== null).length;

  return {
    matches,
    extraEvents: EXTRA_DEFENDING_EVENTS.map((d) => ({
      ...d,
      totals: ratioTotals(own.filter((e) => e.event_type === d.type)),
    })),
    volume: {
      defensiveActions: defensive.length,
      tackles: own.filter((e) => e.event_type === "tackle").length,
      interceptions: own.filter((e) => e.event_type === "interception").length,
      clearances: own.filter((e) => e.event_type === "clearance").length,
      blocks: own.filter((e) => e.event_type === "block").length,
      duels: own.filter((e) => e.event_type === "duel").length,
      aerials: own.filter((e) => e.event_type === "aerial_duel").length,
      losses: losses.length,
      recoveries: recoveries.length,
    },
    families,
    allActions: family("all", "All defensive actions", defensive),
    duels: ratioTotals(own.filter((e) => e.event_type === "duel")),
    aerials: ratioTotals(own.filter((e) => e.event_type === "aerial_duel")),
    recovery: {
      recoveries: recoveries.length,
      duplicateRows: Math.max(0, duplicateRows),
      withLocation: recoveryPoints.length,
      points: recoveryPoints,
      byThird: DEFEND_THIRDS.map((t) => {
        const row = thirdAcc.get(t);
        return {
          third: t,
          label: THIRD_LABEL[t],
          actions: row?.actions ?? 0,
          recoveries: row?.recoveries ?? 0,
          losses: row?.losses ?? 0,
          recoveryShare: share(row?.recoveries ?? 0, recoveryPoints.length),
        };
      }),
      defensiveThirdByChannel: CHANNELS.map((c) => ({
        channel: c.key,
        label: c.label,
        count: defThirdChannels.get(c.key) ?? 0,
      })),
      defensiveThird: defThird,
      middleThird: midThird,
      attackingThird: attThird,
    },
    losses: {
      total: losses.length,
      points: lossPoints,
      byThird: DEFEND_THIRDS.map((t) => {
        const row = thirdAcc.get(t);
        return {
          third: t,
          label: THIRD_LABEL[t],
          actions: row?.actions ?? 0,
          recoveries: row?.recoveries ?? 0,
          losses: row?.losses ?? 0,
          recoveryShare: share(row?.recoveries ?? 0, recoveryPoints.length),
        };
      }),
    },
    concession: {
      goals: concededEvents.length,
      rows: concededRows,
      byCause: [
        ...CONCESSION_CAUSES.map((c) => ({
          key: c.key as string,
          label: c.label,
          color: c.color,
          count: causeCount.get(c.key) ?? 0,
        })),
        { key: "not_tagged", label: "Not tagged", color: "#94a3b8", count: causeNotTagged },
      ],
      causeNotTagged,
      withTaggedLane: taggedLane,
      withDerivedLane: derivedLane,
      laneUnknown: unknownLane,
      withOrigin,
      withFinish,
      scorerTagged,
    },
    channels: CHANNELS.map((c) => {
      const row = channelAcc.get(c.key);
      return {
        channel: c.key,
        label: c.label,
        color: c.color,
        actions: row?.actions ?? 0,
        recoveries: row?.recoveries ?? 0,
        losses: row?.losses ?? 0,
        concessions: row?.concessions ?? 0,
      };
    }),
    thirds: DEFEND_THIRDS.map((t) => {
      const row = thirdAcc.get(t);
      return {
        third: t,
        label: THIRD_LABEL[t],
        actions: row?.actions ?? 0,
        recoveries: row?.recoveries ?? 0,
        losses: row?.losses ?? 0,
        recoveryShare: share(row?.recoveries ?? 0, recoveryPoints.length),
      };
    }),
    trends: [...trendAcc.entries()].map(([matchId, r]) => ({
      matchId,
      defensiveActions: r.defensiveActions,
      recoveries: r.recoveries,
      losses: r.losses,
      conceded: r.conceded,
      tackleSuccess: ratioTotals(r.tackles).accuracy == null
        ? null
        : round2(ratioTotals(r.tackles).accuracy!),
    })),
    secondBalls,
    pressing: (() => {
      const oppRegains = recoveryPoints.filter((p) => p.x >= 50).length;
      const defPts = toPoints(defensive);
      const oppDef = defPts.filter((p) => p.x >= 50).length;
      const ownPts = toPoints(own);
      const ft = ownPts.filter((p) => thirdOfX(p.x) === "attacking").length;
      return {
        oppHalfRegains: oppRegains,
        oppHalfRegainsPerMatch: matches > 0 ? round2(oppRegains / matches) : null,
        oppHalfRegainShare: share(oppRegains, recoveryPoints.length),
        oppHalfDefensiveActions: oppDef,
        oppHalfDefensiveShare: share(oppDef, defPts.length),
        finalThirdActions: ft,
        locatedActions: ownPts.length,
        finalThirdActionShare: share(ft, ownPts.length),
      };
    })(),
    coverage: {
      ownEvents: own.length,
      defensiveActions: defensive.length,
      actionsWithLocation: located,
      actionsWithoutLocation: defensive.length - located,
      concededGoals: concededEvents.length,
      concededWithCause: concededEvents.length - causeNotTagged,
    },
  };
}

// -- Defensive transitions (Sequence Engine output only) -------------------

export interface DefensiveTransitionReport {
  /** Sequences that started from a regain or a won ball. */
  sequences: number;
  fromRegain: number;
  fromTransition: number;
  startedInDefensiveThird: number;
  reachedFinalThird: number;
  producedShot: number;
  producedGoal: number;
  /** CONVERSION, 0-100 — null when there is no denominator. */
  toFinalThird: number | null;
  toShot: number | null;
  toGoal: number | null;
  /** Sequences whose reach could be judged at all. */
  measurable: number;
}

/**
 * Recovery-to-attack behaviour, read from sequences the shared engine already
 * reconstructed. No sequence is rebuilt and no timing verdict is used here.
 */
export function analyseDefensiveTransitions(
  sequences: readonly MatchSequence[],
): DefensiveTransitionReport {
  const transitions = sequences.filter(
    (s) => s.sequence_type === "regain_to_attack" || s.sequence_type === "transition_to_attack",
  );
  let measurable = 0;
  let final = 0;
  let shot = 0;
  let goal = 0;
  let defThird = 0;
  for (const s of transitions) {
    if (s.metrics.finalThirdEntry !== null) measurable++;
    if (s.metrics.finalThirdEntry === true) final++;
    if (s.metrics.shots > 0) shot++;
    if (s.metrics.goals > 0) goal++;
    if (s.metrics.startThird === "defensive") defThird++;
  }
  const total = transitions.length;
  return {
    sequences: total,
    fromRegain: transitions.filter((s) => s.sequence_type === "regain_to_attack").length,
    fromTransition: transitions.filter((s) => s.sequence_type === "transition_to_attack").length,
    startedInDefensiveThird: defThird,
    reachedFinalThird: final,
    producedShot: shot,
    producedGoal: goal,
    toFinalThird: share(final, measurable),
    toShot: share(shot, total),
    toGoal: share(goal, total),
    measurable,
  };
}
