// Football Context — pure derivation layer.
//
// Events → Pitch Orientation Engine → Football Context → Analytics
//
// Analytics MUST NOT re-derive thirds, zones, entries, progression,
// direction of play, or distance to goal. They call into this module and
// consume the derived context instead. This guarantees every metric uses
// identical football definitions.
//
// No I/O. No DB access. No mutation of input events.

import {
  type AttackingDirection,
  type FieldHalf,
  type MatchPeriod,
  type PeriodOrientationConfig,
  type PitchLayout,
  type PitchThird,
  type Point,
  type SegmentId,
  type SegmentedOrientation,
  crossedMiddleThird,
  crossedThird,
  distanceToOpponentGoal,
  distanceTowardsGoal,
  enteredFinalThird,
  enteredPenaltyArea,
  enteredOwnPenaltyArea,
  getFieldHalf,
  getPitchThird,
  getSegmentDirection,
  inOpponentPenaltyArea,
  inOwnPenaltyArea,
  isBackwardAction,
  isForwardAction,
  isLateralAction,
  isProgressiveAction,
  isValidPoint,
  leftDefensiveThird,
  normalizeCoordinates,
  segmentsFromPeriods,
  THIRDS_LAYOUT,
} from "@/lib/pitch-orientation";

// -- Minimal event shape the context layer needs ---------------------------
// This is intentionally a structural subtype: raw DB rows, in-memory drafts,
// and future data sources all satisfy it as long as they expose these fields.
export interface ContextEvent {
  id: string;
  segmentId: SegmentId; // e.g. "first_half", "clip_3", "training_1"
  x_start: number | null;
  y_start: number | null;
  x_end: number | null;
  y_end: number | null;
  // Optional pass-throughs used by higher-level analytics (never mutated here):
  event_type?: string;
  outcome?: string;
  player_id?: string | null;
  possession_id?: string | null;
  minute?: number;
  second?: number;
  // Needed so shared resolvers (shot de-duplication, recoveries) can pair
  // rows exactly as the rest of the app does.
  match_id?: string | null;
  side?: string | null;
  parent_event_id?: string | null;
}

// -- Adapter: raw match_events row → ContextEvent --------------------------
// Canonical bridge from the current DB schema (periods, x_start / y_start /
// x_end / y_end) into the shape the context layer consumes. Analytics call
// `events.map(toContextEvent)` and never handle raw rows themselves.
export interface RawMatchEventRow {
  id: string;
  period: MatchPeriod;
  x_start: number | null;
  y_start: number | null;
  x_end: number | null;
  y_end: number | null;
  event_type?: string;
  outcome?: string;
  player_id?: string | null;
  possession_id?: string | null;
  minute?: number;
  second?: number;
  match_id?: string | null;
  side?: string | null;
  parent_event_id?: string | null;
}

export function toContextEvent(row: RawMatchEventRow): ContextEvent {
  return {
    id: row.id,
    segmentId: row.period,
    x_start: row.x_start,
    y_start: row.y_start,
    x_end: row.x_end,
    y_end: row.y_end,
    event_type: row.event_type,
    outcome: row.outcome,
    player_id: row.player_id ?? null,
    possession_id: row.possession_id ?? null,
    minute: row.minute,
    second: row.second,
    match_id: row.match_id ?? null,
    side: row.side ?? null,
    parent_event_id: row.parent_event_id ?? null,
  };
}

// -- Direction of play -----------------------------------------------------
export type PlayDirection = "forward" | "backward" | "lateral";

// -- Derived context per event --------------------------------------------
export interface EventContext {
  eventId: string;
  segmentId: SegmentId;
  attackingDirection: AttackingDirection;

  // Normalized frame (our team attacks toward y=100). Always present when
  // the raw event has valid coordinates; null otherwise.
  start: Point | null;
  end: Point | null;

  // Zone classifications (default = thirds; override via options.layout).
  startThird: PitchThird | null;
  endThird: PitchThird | null;
  startHalf: FieldHalf | null;
  endHalf: FieldHalf | null;
  startZone: string | null; // from configured layout
  endZone: string | null;

  // Motion classifiers (only meaningful when both start and end exist).
  playDirection: PlayDirection | null;
  isProgressive: boolean;
  distanceGain: number | null; // signed progress toward opp goal
  distanceToGoalStart: number | null;
  distanceToGoalEnd: number | null;

  // Boolean tactical facts.
  inOpponentBoxStart: boolean;
  inOpponentBoxEnd: boolean;
  inOwnBoxStart: boolean;
  inOwnBoxEnd: boolean;
  enteredFinalThird: boolean;
  enteredPenaltyArea: boolean;
  enteredOwnPenaltyArea: boolean;
  leftDefensiveThird: boolean;
  crossedMiddleThird: boolean;
  crossedThird: boolean;
}

export interface BuildContextOptions {
  // Pluggable pitch layout for zone classification. Defaults to thirds.
  layout?: PitchLayout<string>;
}

// -- Axis adapter ----------------------------------------------------------
// Events are tagged on a LANDSCAPE pitch canvas: the halfway line is vertical
// at x = 50, so `x` is the goal-to-goal (length) axis and `y` is the width.
// The Pitch Orientation Engine models a PORTRAIT pitch instead (`y` = length,
// our team attacks toward y = 100). Without this transpose every derived
// spatial fact — thirds, box entries, progression, distance to goal, line
// height — would be measured across the pitch's width instead of its length.
// Transposing here, once, is the only place the two conventions meet.
function toEngineFrame(p: Point): Point {
  return { x: p.y, y: p.x };
}

// -- Core builder ----------------------------------------------------------

export function buildEventContext(
  event: ContextEvent,
  orientation: SegmentedOrientation,
  opts: BuildContextOptions = {},
): EventContext {
  const layout = opts.layout ?? (THIRDS_LAYOUT as PitchLayout<string>);
  const direction = getSegmentDirection(orientation, event.segmentId);

  const rawStart: Point | null =
    event.x_start != null && event.y_start != null ? { x: event.x_start, y: event.y_start } : null;
  const rawEnd: Point | null =
    event.x_end != null && event.y_end != null ? { x: event.x_end, y: event.y_end } : null;

  const start = isValidPoint(rawStart)
    ? normalizeCoordinates(toEngineFrame(rawStart), direction)
    : null;
  const end = isValidPoint(rawEnd) ? normalizeCoordinates(toEngineFrame(rawEnd), direction) : null;

  const hasBoth = start !== null && end !== null;

  const distanceGain = hasBoth ? distanceTowardsGoal(start!, end!) : null;
  const playDirection: PlayDirection | null = !hasBoth
    ? null
    : isForwardAction(start!, end!)
      ? "forward"
      : isBackwardAction(start!, end!)
        ? "backward"
        : isLateralAction(start!, end!)
          ? "lateral"
          : "lateral";

  return {
    eventId: event.id,
    segmentId: event.segmentId,
    attackingDirection: direction,

    start,
    end,

    startThird: start ? getPitchThird(start) : null,
    endThird: end ? getPitchThird(end) : null,
    startHalf: start ? getFieldHalf(start) : null,
    endHalf: end ? getFieldHalf(end) : null,
    startZone: start ? layout.classify(start) : null,
    endZone: end ? layout.classify(end) : null,

    playDirection,
    isProgressive: hasBoth ? isProgressiveAction(start!, end!) : false,
    distanceGain,
    distanceToGoalStart: start ? distanceToOpponentGoal(start) : null,
    distanceToGoalEnd: end ? distanceToOpponentGoal(end) : null,

    inOpponentBoxStart: start ? inOpponentPenaltyArea(start) : false,
    inOpponentBoxEnd: end ? inOpponentPenaltyArea(end) : false,
    inOwnBoxStart: start ? inOwnPenaltyArea(start) : false,
    inOwnBoxEnd: end ? inOwnPenaltyArea(end) : false,
    enteredFinalThird: hasBoth ? enteredFinalThird(start!, end!) : false,
    enteredPenaltyArea: hasBoth ? enteredPenaltyArea(start!, end!) : false,
    enteredOwnPenaltyArea: hasBoth ? enteredOwnPenaltyArea(start!, end!) : false,
    leftDefensiveThird: hasBoth ? leftDefensiveThird(start!, end!) : false,
    crossedMiddleThird: hasBoth ? crossedMiddleThird(start!, end!) : false,
    crossedThird: hasBoth ? crossedThird(start!, end!) : false,
  };
}

export function buildEventContexts(
  events: ContextEvent[],
  orientation: SegmentedOrientation,
  opts: BuildContextOptions = {},
): EventContext[] {
  return events.map((e) => buildEventContext(e, orientation, opts));
}

// -- Real-match adapter ----------------------------------------------------
// Convenience for the current match schema (periods → segments). Analytics
// modules built on top of match_events can call this directly instead of
// materializing a SegmentedOrientation themselves.
export function buildEventContextsFromPeriods<
  T extends {
    id: string;
    period: MatchPeriod;
    x_start: number | null;
    y_start: number | null;
    x_end: number | null;
    y_end: number | null;
  },
>(
  events: T[],
  periodOrientation: PeriodOrientationConfig,
  opts: BuildContextOptions = {},
): EventContext[] {
  const orientation = segmentsFromPeriods(periodOrientation);
  return events.map((e) =>
    buildEventContext(
      {
        id: e.id,
        segmentId: e.period,
        x_start: e.x_start,
        y_start: e.y_start,
        x_end: e.x_end,
        y_end: e.y_end,
      },
      orientation,
      opts,
    ),
  );
}

// -- Indexed view ----------------------------------------------------------
// Utility for analytics that need O(1) lookup by event id or grouping by
// possession. All values reference the same EventContext instances.
export interface ContextIndex {
  byEventId: Map<string, EventContext>;
  byPossession: Map<string, EventContext[]>;
  all: EventContext[];
}

export function indexContexts(contexts: EventContext[], events: ContextEvent[]): ContextIndex {
  const byEventId = new Map<string, EventContext>();
  const byPossession = new Map<string, EventContext[]>();
  const eventById = new Map(events.map((e) => [e.id, e]));

  for (const ctx of contexts) {
    byEventId.set(ctx.eventId, ctx);
    const possId = eventById.get(ctx.eventId)?.possession_id ?? null;
    if (possId) {
      const arr = byPossession.get(possId) ?? [];
      arr.push(ctx);
      byPossession.set(possId, arr);
    }
  }
  return { byEventId, byPossession, all: contexts };
}
