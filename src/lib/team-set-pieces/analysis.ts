import { readGoalPlacement } from "@/lib/matches/goal-placement";
import { facedSaveXG, hasSaveShotOrigin } from "@/lib/matches/save-geometry";
// Team Set Piece & Goalkeeper Analysis — Phase 8.8.
//
// Own-team analysis of tagged restarts and tagged goalkeeping actions. The
// opponent appears only as a situation against us (a corner or free kick we
// conceded, a shot we faced, a goal we conceded) — never as a team we analyse.
//
// Nothing is re-defined here. Every definition comes from the shared layers
// the Visualization Center and the other team modules already use:
//   * action-taxonomy        — families and ratioTotals
//   * outcome-classification — success / failure / undecided, shot identity
//   * shot-resolution        — one row per shooting attempt
//   * pitch-geometry         — delivery length, direction, box predicates
//   * channels + thirdOfX    — lanes and thirds on oriented coordinates
//   * conceded-goal          — tagged concession cause only
//
// Coordinates arriving here are already oriented by the Team Statistics engine
// (our attack runs towards x = 100, our goal sits at x = 0).
//
// Never fabricated — the taxonomy carries none of it, so each is reported as
// not tagged rather than guessed:
//   save quality, corner delivery type, first contact, the goalkeeper's
//   receiver, free-kick type, and wall behaviour.

import {
  isGoalEvent,
  isShotAttempt,
  isSuccessOutcome,
  type ClassifiableEvent,
} from "@/lib/matches/outcome-classification";
import { canonicalEventId, resolveShotAttempts, resolvedShotTotals } from "@/lib/matches/shot-resolution";
import { ratioTotals, type RatioTotals } from "@/lib/matches/action-taxonomy";
import {
  eventLength,
  isLongDelivery,
  passDirection,
  LONG_DELIVERY,
  type PassDirection,
} from "@/components/matches/maps/map-engine/pitch-geometry";
import { CHANNELS, channelOfY, type ChannelKey } from "@/components/matches/maps/map-engine/channels";
import { readTaggedCause } from "@/lib/matches/conceded-goal";
import { buildFacedGoalFrame, type GoalFrameData } from "@/lib/matches/goal-frame";
import type { OverlayEvent } from "@/components/matches/tagging/event-selection";
import { thirdOfX, THIRD_LABEL, type DefendThird } from "@/lib/team-defending";

export { LONG_DELIVERY };

/** The tagged event fields this module reads. Nothing is written. */
export interface SetPieceEvent extends ClassifiableEvent {
  id: string;
  match_id: string;
  event_type: string;
  outcome: string;
  side: string;
  player_id?: string | null;
  related_player_id?: string | null;
  minute?: number | null;
  second?: number | null;
  parent_event_id?: string | null;
  x_start?: number | null;
  y_start?: number | null;
  x_end?: number | null;
  y_end?: number | null;
  set_piece?: string | null;
  metadata?: unknown;
}

export interface DeliveryPoint {
  id: string;
  matchId: string;
  playerId: string | null;
  minute: number | null;
  x: number;
  y: number;
  /** Delivery target, only when an end point was tagged. */
  endX: number | null;
  endY: number | null;
  /** null when the result was never tagged. */
  won: boolean | null;
  /** null when there is no end point to measure. */
  long: boolean | null;
  /** Tagged event type, e.g. separates a taken free kick from a foul won. */
  eventType?: string;
  /** Minimal event copy so a view can open the canonical video clip. */
  clip?: Record<string, unknown>;
}

export interface DistributionRow {
  key: string;
  label: string;
  count: number;
  share: number | null;
}

const isOwn = (e: SetPieceEvent) => e.side === "own";
const isOpp = (e: SetPieceEvent) => e.side === "opponent";
const typeIs = (...types: string[]) => {
  const set = new Set(types);
  return (e: SetPieceEvent) => set.has(e.event_type ?? "");
};

const share = (n: number, total: number): number | null =>
  total > 0 ? (n / total) * 100 : null;

function toPoint(e: SetPieceEvent): DeliveryPoint | null {
  if (e.x_start == null || e.y_start == null) return null;
  return {
    id: e.id,
    matchId: e.match_id,
    playerId: e.player_id ?? null,
    minute: e.minute ?? null,
    x: e.x_start,
    y: e.y_start,
    endX: e.x_end ?? null,
    endY: e.y_end ?? null,
    won: isSuccessOutcome(e) ? true : e.outcome && e.outcome !== "neutral" ? false : null,
    long: isLongDelivery(eventLength(e as never)),
    eventType: e.event_type,
    clip: (() => {
      const r = e as unknown as Record<string, unknown>;
      return {
        id: e.id, event_type: e.event_type, outcome: e.outcome, minute: e.minute ?? 0, second: e.second ?? 0,
        period: r["period"] ?? undefined, side: e.side, player_id: e.player_id ?? null,
        related_player_id: e.related_player_id ?? null, possession_id: r["possession_id"] ?? null,
        clock_ms: r["clock_ms"] ?? null, video_source_id: r["video_source_id"] ?? null,
        video_start_ms: r["video_start_ms"] ?? null, video_end_ms: r["video_end_ms"] ?? null,
      };
    })(),
  };
}

function countRows<K extends string>(
  keys: readonly { key: K; label: string }[],
  of: (e: SetPieceEvent) => K | null,
  events: readonly SetPieceEvent[],
): { rows: DistributionRow[]; unknown: number } {
  const counts = new Map<K, number>();
  let unknown = 0;
  for (const e of events) {
    const k = of(e);
    if (k == null) unknown++;
    else counts.set(k, (counts.get(k) ?? 0) + 1);
  }
  const total = events.length - unknown;
  return {
    rows: keys.map((k) => ({
      key: k.key,
      label: k.label,
      count: counts.get(k.key) ?? 0,
      share: share(counts.get(k.key) ?? 0, total),
    })),
    unknown,
  };
}

const THIRD_KEYS: readonly { key: DefendThird; label: string }[] = (
  ["defensive", "middle", "attacking"] as DefendThird[]
).map((k) => ({ key: k, label: THIRD_LABEL[k] }));

const CHANNEL_KEYS: readonly { key: ChannelKey; label: string }[] = CHANNELS.map((c) => ({
  key: c.key,
  label: c.label,
}));

const thirdOf = (e: SetPieceEvent): DefendThird | null =>
  e.x_start == null ? null : thirdOfX(e.x_start);
const channelOf = (e: SetPieceEvent): ChannelKey | null =>
  e.y_start == null ? null : channelOfY(e.y_start).key;

// ---------------------------------------------------------------------------
// Set pieces
// ---------------------------------------------------------------------------

/** Which restart family a row belongs to, and from whose perspective. */
export type SetPieceSide = "attacking" | "defensive";

export interface SetPieceFamily {
  key: string;
  label: string;
  side: SetPieceSide;
  /** Volume, decided results and undecided rows — one shared calculation. */
  totals: RatioTotals;
  points: DeliveryPoint[];
  withoutLocation: number;
  byThird: DistributionRow[];
  byChannel: DistributionRow[];
  /** Set to true when the family's result is not part of the taxonomy. */
  resultNotTagged: boolean;
}

export interface SetPieceShotSummary {
  /** Shots (after de-duplication) carrying a tagged set-piece phase. */
  taggedShots: number;
  taggedGoals: number;
  /** Shots with no set-piece tag at all — the reason the split is limited. */
  shotsWithoutTag: number;
  byPhase: DistributionRow[];
  /** false when not a single shot carries a set-piece tag. */
  supported: boolean;
}

export interface SetPieceDefenceSummary {
  cornersAgainst: number;
  freeKicksAgainst: number;
  throwInsAgainst: number;
  penaltiesAgainst: number;
  /** Conceded goals whose TAGGED cause is a set piece or a penalty. */
  concededFromSetPiece: number;
  concededFromPenalty: number;
  concededGoals: number;
  /** Conceded goals carrying no tagged cause at all. */
  concededCauseNotTagged: number;
}

export interface TeamSetPieceAnalysis {
  matches: number;
  summary: {
    setPiecesFor: number;
    setPiecesAgainst: number;
    cornersFor: number;
    cornersAgainst: number;
    freeKicksFor: number;
    freeKicksAgainst: number;
    throwIns: number;
    goalKicks: number;
    penaltiesFor: number;
    penaltiesAgainst: number;
    cornersForPerMatch: number | null;
    cornersAgainstPerMatch: number | null;
  };
  families: SetPieceFamily[];
  shots: SetPieceShotSummary;
  defence: SetPieceDefenceSummary;
  coverage: {
    total: number;
    withLocation: number;
    withoutLocation: number;
    withDeliveryTarget: number;
    resultTagged: number;
    resultNotTagged: number;
  };
  trends: {
    matchId: string;
    cornersFor: number;
    cornersAgainst: number;
    freeKicksFor: number;
    throwIns: number;
    goalKicks: number;
    setPieceShots: number;
    setPieceGoals: number;
  }[];
}

interface FamilySpec {
  key: string;
  label: string;
  side: SetPieceSide;
  match: (e: SetPieceEvent) => boolean;
  /** true when the taxonomy stores no result for this restart. */
  resultNotTagged?: boolean;
}

const FAMILY_SPECS: readonly FamilySpec[] = [
  {
    key: "corner_for",
    label: "Attacking corners",
    side: "attacking",
    match: (e) => isOwn(e) && e.event_type === "corner_won",
  },
  {
    key: "corner_against",
    label: "Defensive corners",
    side: "defensive",
    match: (e) =>
      (isOwn(e) && e.event_type === "corner_conceded") ||
      (isOpp(e) && e.event_type === "corner_won"),
  },
  {
    key: "free_kick_for",
    label: "Attacking free kicks (fouls won)",
    side: "attacking",
    match: (e) => isOwn(e) && (e.event_type === "free_kick" || e.event_type === "foul_won"),
  },
  {
    key: "free_kick_against",
    label: "Defensive free kicks (fouls conceded)",
    side: "defensive",
    match: (e) =>
      (isOwn(e) && e.event_type === "foul_committed") ||
      (isOpp(e) && (e.event_type === "free_kick" || e.event_type === "foul_won")),
  },
  {
    key: "throw_in_for",
    label: "Our throw-ins",
    side: "attacking",
    match: (e) => isOwn(e) && e.event_type === "throw_in",
  },
  {
    key: "throw_in_against",
    label: "Throw-ins against us",
    side: "defensive",
    match: (e) => isOpp(e) && e.event_type === "throw_in",
  },
  {
    key: "goal_kick",
    label: "Our goal kicks",
    side: "attacking",
    match: (e) => isOwn(e) && e.event_type === "goal_kick",
  },
  {
    key: "penalty_for",
    label: "Our penalties",
    side: "attacking",
    match: (e) => isOwn(e) && (e.event_type === "penalty" || e.event_type === "penalty_won"),
  },
  {
    key: "penalty_against",
    label: "Penalties against us",
    side: "defensive",
    match: (e) =>
      (isOwn(e) && e.event_type === "penalty_conceded") ||
      (isOpp(e) && e.event_type === "penalty"),
  },
];

const CONCEDED_GOAL = "conceded_goal";

/** Only explicit parent links establish a shared penalty; never infer from clocks or actors. */
function familyRows(events: readonly SetPieceEvent[], spec: FamilySpec): SetPieceEvent[] {
  const rows = events.filter(spec.match);
  if (spec.key !== "penalty_for" && spec.key !== "penalty_against") return rows;
  const penalties = new Map<string, SetPieceEvent>();
  for (const row of rows) {
    const key = JSON.stringify([row.match_id, canonicalEventId(row)]);
    // When a kick is explicitly linked to its award, retain the kick's tagged
    // location/result. An award without a kick still counts, without a guessed result.
    if (!penalties.has(key) || row.event_type === "penalty") penalties.set(key, row);
  }
  return [...penalties.values()];
}

export function analyseTeamSetPieces(
  events: readonly SetPieceEvent[],
  matchCount: number,
): TeamSetPieceAnalysis {
  const families: SetPieceFamily[] = FAMILY_SPECS.map((spec) => {
    const rows = familyRows(events, spec);
    const points = rows.map(toPoint).filter((p): p is DeliveryPoint => p !== null);
    return {
      key: spec.key,
      label: spec.label,
      side: spec.side,
      totals: ratioTotals(rows),
      points,
      withoutLocation: rows.length - points.length,
      byThird: countRows(THIRD_KEYS, thirdOf, rows).rows,
      byChannel: countRows(CHANNEL_KEYS, channelOf, rows).rows,
      resultNotTagged: spec.resultNotTagged ?? false,
    };
  });

  const count = (key: string) => families.find((f) => f.key === key)?.totals.attempts ?? 0;
  const restartIds = new Set(FAMILY_SPECS.flatMap((spec) => familyRows(events, spec).map((e) => e.id)));
  const allRows = events.filter((e) => restartIds.has(e.id));

  // --- set-piece shots: only where a shot carries a tagged phase ---
  const ownShots = resolveShotAttempts(events.filter((e) => isOwn(e) && isShotAttempt(e)));
  const tagged = ownShots.filter((e) => !!e.set_piece);
  const phases = [...new Set(tagged.map((e) => e.set_piece as string))].sort();
  const shots: SetPieceShotSummary = {
    taggedShots: tagged.length,
    taggedGoals: tagged.filter(isGoalEvent).length,
    shotsWithoutTag: ownShots.length - tagged.length,
    byPhase: phases.map((p) => ({
      key: p,
      label: p.replace(/_/g, " "),
      count: tagged.filter((e) => e.set_piece === p).length,
      share: share(tagged.filter((e) => e.set_piece === p).length, tagged.length),
    })),
    supported: tagged.length > 0,
  };

  // --- defensive side ---
  const conceded = events.filter((e) => e.event_type === CONCEDED_GOAL);
  const causes = conceded.map((e) => readTaggedCause(e.metadata));
  const defence: SetPieceDefenceSummary = {
    cornersAgainst: count("corner_against"),
    freeKicksAgainst: count("free_kick_against"),
    throwInsAgainst: count("throw_in_against"),
    penaltiesAgainst: count("penalty_against"),
    concededFromSetPiece: causes.filter((c) => c === "set_piece").length,
    concededFromPenalty: causes.filter((c) => c === "penalty").length,
    concededGoals: conceded.length,
    concededCauseNotTagged: causes.filter((c) => c === null).length,
  };

  const setPiecesFor =
    count("corner_for") +
    count("free_kick_for") +
    count("throw_in_for") +
    count("goal_kick") +
    count("penalty_for");
  const setPiecesAgainst =
    count("corner_against") +
    count("free_kick_against") +
    count("throw_in_against") +
    count("penalty_against");

  // --- per match trend ---
  const matchIds = [...new Set(allRows.map((e) => e.match_id))];
  const trends = matchIds.map((matchId) => {
    const inMatch = (fn: (e: SetPieceEvent) => boolean) =>
      events.filter((e) => e.match_id === matchId && fn(e)).length;
    const spec = (key: string) => FAMILY_SPECS.find((s) => s.key === key)!.match;
    return {
      matchId,
      cornersFor: inMatch(spec("corner_for")),
      cornersAgainst: inMatch(spec("corner_against")),
      freeKicksFor: inMatch(spec("free_kick_for")),
      throwIns: inMatch(spec("throw_in_for")),
      goalKicks: inMatch(spec("goal_kick")),
      setPieceShots: tagged.filter((e) => e.match_id === matchId).length,
      setPieceGoals: tagged.filter((e) => e.match_id === matchId && isGoalEvent(e)).length,
    };
  });

  const located = allRows.filter((e) => e.x_start != null && e.y_start != null).length;
  const decided = allRows.filter(
    (e) => e.outcome && e.outcome !== "neutral" && e.outcome !== "unknown",
  ).length;

  return {
    matches: matchCount,
    summary: {
      setPiecesFor,
      setPiecesAgainst,
      cornersFor: count("corner_for"),
      cornersAgainst: count("corner_against"),
      freeKicksFor: count("free_kick_for"),
      freeKicksAgainst: count("free_kick_against"),
      throwIns: count("throw_in_for"),
      goalKicks: count("goal_kick"),
      penaltiesFor: count("penalty_for"),
      penaltiesAgainst: count("penalty_against"),
      cornersForPerMatch: matchCount > 0 ? count("corner_for") / matchCount : null,
      cornersAgainstPerMatch: matchCount > 0 ? count("corner_against") / matchCount : null,
    },
    families,
    shots,
    defence,
    coverage: {
      total: allRows.length,
      withLocation: located,
      withoutLocation: allRows.length - located,
      withDeliveryTarget: allRows.filter((e) => e.x_end != null && e.y_end != null).length,
      resultTagged: decided,
      resultNotTagged: allRows.length - decided,
    },
    trends,
  };
}

// ---------------------------------------------------------------------------
// Goalkeeping
// ---------------------------------------------------------------------------

export interface GoalkeepingDistribution {
  totals: RatioTotals;
  points: DeliveryPoint[];
  withoutLocation: number;
  /** Deliveries with no end point cannot be measured at all. */
  withoutTarget: number;
  byLength: DistributionRow[];
  byDirection: DistributionRow[];
  byChannel: DistributionRow[];
  /** Mean length in normalized units of the measurable deliveries. */
  averageLength: number | null;
}

export interface TeamGoalkeepingAnalysis {
  matches: number;
  actions: {
    total: number;
    saves: number;
    goalKicks: number;
    clearances: number;
    byType: DistributionRow[];
  };
  saves: {
    totals: RatioTotals;
    points: DeliveryPoint[];
    withoutLocation: number;
    /** Opponent shot attempts that were tagged; null when none were. */
    shotsFaced: number | null;
    shotsOnTargetFaced: number | null;
    goalsConceded: number;
    saveRate: number | null;
    /** Keeper-faced on-target balls: tagged saves + conceded goals (own goals excluded). */
    keeperFaced: number;
    /** Saves / (saves + goals conceded excluding own goals); null when neither exists. */
    keeperSaveRate: number | null;
    ownGoalsExcluded: number;
    xg: number | null;
    xgKnown: number;
    xgUnknown: number;
  };
  /** Save vs goal by tagged "Where on goal" cell; never inferred. */
  placement: {
    cells: { key: string; height: "top" | "mid" | "low"; side: "left" | "center" | "right"; saves: number; goals: number }[];
    byHeight: { key: "top" | "mid" | "low"; label: string; saves: number; goals: number; saveRate: number | null }[];
    bySide: { key: "left" | "center" | "right"; label: string; saves: number; goals: number; saveRate: number | null }[];
    savesWithoutPlacement: number;
    goalsWithoutPlacement: number;
  };
  distribution: {
    all: GoalkeepingDistribution;
    goalKicks: GoalkeepingDistribution;
    clearances: GoalkeepingDistribution;
  };
  buildUp: {
    /** Passes by players listed as goalkeepers in the squad. */
    passes: number;
    completed: number;
    accuracy: number | null;
    /** How the keeper was identified — squad position, never inferred. */
    basis: "squad_position";
    supported: boolean;
  };
  /** Additional tagged keeper work (claims, punches, penalty saves, sweeping). */
  keeperWork: {
    claims: number;
    punches: number;
    penaltySaves: number;
    sweeper: number;
    /** Claim + punch locations; kind is the tagged event type. */
    aerial: (DeliveryPoint & { kind: "claim" | "punch" })[];
    sweeperPoints: DeliveryPoint[];
    aerialWithoutLocation: number;
    /** Share of tagged aerial interventions that were claims (held), not punches. */
    claimShare: number | null;
  };
  /** Opponent shots against us drawn on the goal frame (tagged placement only). */
  facedFrame: GoalFrameData;
  notTagged: string[];
}

const LENGTH_KEYS = [
  { key: "short", label: `Short (< ${LONG_DELIVERY} units)` },
  { key: "long", label: `Long (≥ ${LONG_DELIVERY} units)` },
] as const;

const DIRECTION_KEYS = [
  { key: "forward", label: "Forward" },
  { key: "lateral", label: "Sideways" },
  { key: "backward", label: "Backward" },
] as const;

function distributionOf(rows: readonly SetPieceEvent[]): GoalkeepingDistribution {
  const points = rows.map(toPoint).filter((p): p is DeliveryPoint => p !== null);
  const lengths = rows
    .map((e) => eventLength(e as never))
    .filter((l): l is number => l !== null);
  const lengthOf = (e: SetPieceEvent): "short" | "long" | null => {
    const long = isLongDelivery(eventLength(e as never));
    return long == null ? null : long ? "long" : "short";
  };
  const dirOf = (e: SetPieceEvent): PassDirection | null => passDirection(e as never);
  const endChannel = (e: SetPieceEvent): ChannelKey | null =>
    e.y_end == null ? null : channelOfY(e.y_end).key;
  return {
    totals: ratioTotals(rows),
    points,
    withoutLocation: rows.length - points.length,
    withoutTarget: rows.filter((e) => e.x_end == null || e.y_end == null).length,
    byLength: countRows(LENGTH_KEYS, lengthOf, rows).rows,
    byDirection: countRows(DIRECTION_KEYS, dirOf, rows).rows,
    byChannel: countRows(CHANNEL_KEYS, endChannel, rows).rows,
    averageLength: lengths.length
      ? lengths.reduce((a, b) => a + b, 0) / lengths.length
      : null,
  };
}

function goalkeeperPlacement(
  saves: readonly SetPieceEvent[],
  goals: readonly SetPieceEvent[],
): TeamGoalkeepingAnalysis["placement"] {
  const H = ["top", "mid", "low"] as const;
  const S = ["left", "center", "right"] as const;
  const cells = H.flatMap((height) =>
    S.map((side) => ({ key: `${height}_${side}`, height, side, saves: 0, goals: 0 })),
  );
  let savesWithoutPlacement = 0;
  let goalsWithoutPlacement = 0;
  const add = (e: SetPieceEvent, kind: "saves" | "goals") => {
    const p = readGoalPlacement(e.metadata);
    const cell = p ? cells.find((c) => c.key === p) : undefined;
    if (cell) cell[kind] += 1;
    else if (kind === "saves") savesWithoutPlacement += 1;
    else goalsWithoutPlacement += 1;
  };
  saves.forEach((e) => add(e, "saves"));
  goals.forEach((e) => add(e, "goals"));
  const rate = (sv: number, g: number) => (sv + g > 0 ? (sv / (sv + g)) * 100 : null);
  const sum = (pick: (c: (typeof cells)[number]) => boolean) => {
    const sel = cells.filter(pick);
    const sv = sel.reduce((a, c) => a + c.saves, 0);
    const g = sel.reduce((a, c) => a + c.goals, 0);
    return { saves: sv, goals: g, saveRate: rate(sv, g) };
  };
  const HL = { top: "High", mid: "Middle height", low: "Low / ground" } as const;
  const SL = { left: "Left side", center: "Centre", right: "Right side" } as const;
  return {
    cells,
    byHeight: H.map((key) => ({ key, label: HL[key], ...sum((c) => c.height === key) })),
    bySide: S.map((key) => ({ key, label: SL[key], ...sum((c) => c.side === key) })),
    savesWithoutPlacement,
    goalsWithoutPlacement,
  };
}

export function analyseTeamGoalkeeping(
  events: readonly SetPieceEvent[],
  matchCount: number,
  /** Squad players whose listed position is goalkeeper. */
  goalkeeperIds: ReadonlySet<string> = new Set(),
): TeamGoalkeepingAnalysis {
  const own = events.filter(isOwn);
  // Penalty saves are keeper saves too: they count in saves, placement and save rate.
  const saves = own.filter(typeIs("save", "penalty_save"));
  const goalKicks = own.filter(typeIs("goal_kick"));
  // Only clearances made by a listed goalkeeper belong to keeper work; when no
  // keeper is identified the family stays empty rather than borrowing outfield
  // clearances.
  const clearances = own.filter(
    (e) => e.event_type === "clearance" && !!e.player_id && goalkeeperIds.has(e.player_id),
  );

  const faced = resolvedShotTotals(events.filter((e) => isOpp(e) && isShotAttempt(e)));
  const concededRows = events.filter((e) => e.event_type === CONCEDED_GOAL);
  const goalsConceded = concededRows.length;
  const isOwnGoal = (e: SetPieceEvent) =>
    (e.metadata as { cause?: unknown } | null | undefined)?.cause === "own_goal";
  const keeperGoals = concededRows.filter((e) => !isOwnGoal(e));
  const keeperFaced = saves.length + keeperGoals.length;
  const placement = goalkeeperPlacement(saves, keeperGoals);

  const savePoints = saves.map((e) => hasSaveShotOrigin(e.metadata)
    ? toPoint({ ...e, x_start: e.x_end ?? null, y_start: e.y_end ?? null, x_end: null, y_end: null })
    : toPoint(e)).filter((p): p is DeliveryPoint => p !== null);
  const saveXgValues = saves.map((e) => facedSaveXG({
    ...e, x_start: e.x_start ?? null, y_start: e.y_start ?? null,
  })).filter((v): v is number => v !== null);
  const gkPasses = own.filter(
    (e) => e.event_type === "pass" && !!e.player_id && goalkeeperIds.has(e.player_id),
  );
  const gkPassTotals = ratioTotals(gkPasses);

  const actionTypes: DistributionRow[] = [
    { key: "save", label: "Saves", count: saves.length, share: null },
    { key: "goal_kick", label: "Goal kicks", count: goalKicks.length, share: null },
    { key: "clearance", label: "Keeper clearances", count: clearances.length, share: null },
  ];
  const actionTotal = saves.length + goalKicks.length + clearances.length;
  for (const row of actionTypes) row.share = share(row.count, actionTotal);

  return {
    matches: matchCount,
    actions: {
      total: actionTotal,
      saves: saves.length,
      goalKicks: goalKicks.length,
      clearances: clearances.length,
      byType: actionTypes,
    },
    saves: {
      totals: ratioTotals(saves),
      points: savePoints,
      withoutLocation: saves.length - savePoints.length,
      shotsFaced: faced.attempts === 0 ? null : faced.attempts,
      shotsOnTargetFaced: faced.onTarget === 0 ? null : faced.onTarget,
      goalsConceded,
      saveRate: faced.onTarget > 0 ? (saves.length / faced.onTarget) * 100 : null,
      keeperFaced,
      keeperSaveRate: keeperFaced > 0 ? (saves.length / keeperFaced) * 100 : null,
      ownGoalsExcluded: goalsConceded - keeperGoals.length,
      xg: saveXgValues.length ? saveXgValues.reduce((sum, v) => sum + v, 0) : null,
      xgKnown: saveXgValues.length,
      xgUnknown: saves.length - saveXgValues.length,
    },
    placement,
    distribution: {
      all: distributionOf([...goalKicks, ...clearances]),
      goalKicks: distributionOf(goalKicks),
      clearances: distributionOf(clearances),
    },
    buildUp: {
      passes: gkPassTotals.attempts,
      completed: gkPassTotals.successful,
      accuracy: gkPassTotals.accuracy,
      basis: "squad_position",
      supported: goalkeeperIds.size > 0,
    },
    keeperWork: (() => {
      const claims = own.filter(typeIs("claim"));
      const punches = own.filter(typeIs("punch"));
      const sweep = own.filter(typeIs("sweeper_keeper"));
      const aerial: (DeliveryPoint & { kind: "claim" | "punch" })[] = [];
      for (const e of [...claims, ...punches]) {
        const p = toPoint(e);
        if (p) aerial.push({ ...p, kind: e.event_type === "claim" ? "claim" : "punch" });
      }
      const aerialTotal = claims.length + punches.length;
      return {
        claims: claims.length,
        punches: punches.length,
        penaltySaves: own.filter(typeIs("penalty_save")).length,
        sweeper: sweep.length,
        aerial,
        sweeperPoints: sweep.map(toPoint).filter((p): p is DeliveryPoint => p !== null),
        aerialWithoutLocation: aerialTotal - aerial.length,
        claimShare: aerialTotal > 0 ? (claims.length / aerialTotal) * 100 : null,
      };
    })(),
    facedFrame: buildFacedGoalFrame(events as unknown as OverlayEvent[]),
    notTagged: [
      "Save quality (comfortable / difficult) is not part of the taxonomy.",
      "Corner delivery type (inswinger, outswinger, short) is not tagged.",
      "First contact on a set piece is not tagged.",
      "The receiver of a goal kick or clearance is not tagged.",
      "Free-kick type (direct, indirect, cross) is not tagged.",
      "Wall behaviour is not tagged.",
    ],
  };
}
