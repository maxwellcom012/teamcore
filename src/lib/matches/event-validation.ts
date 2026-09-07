// Event validation & data-quality reporting.
//
// Read-only: it never edits, deletes or re-tags an event. It reports what the
// stored data actually contains so screens can show "Not tagged" instead of a
// misleading 0, and so invalid classifications are visible.

import {
  classifyOutcome,
  isShotAttempt,
  type ClassifiableEvent,
} from "./outcome-classification";
import { duplicateShotRows, type ResolvableShotEvent } from "./shot-resolution";

export interface ValidatableEvent extends ResolvableShotEvent, ClassifiableEvent {
  period?: string | null;
  x_start?: number | null;
  y_start?: number | null;
  x_end?: number | null;
  y_end?: number | null;
  video_start_ms?: number | null;
}

/** Event families whose analytical value depends on a pitch location. */
export const LOCATION_REQUIRED_TYPES = new Set<string>([
  "shot",
  "goal",
  "penalty",
  "own_goal",
  "conceded_goal",
  "assist",
  "corner_won",
  "corner_conceded",
  "goal_kick",
  "throw_in",
  "tackle",
  "interception",
  "clearance",
  "block",
]);

/** Event families that must name the player who performed the action. */
export const PLAYER_REQUIRED_TYPES = new Set<string>([
  "shot",
  "goal",
  "penalty",
  "assist",
  "pass",
  "pass_key",
  "cross",
  "through_ball",
  "long_ball",
  "dribble",
  "tackle",
  "interception",
  "clearance",
  "block",
  "duel",
  "aerial_duel",
  "yellow_card",
  "red_card",
]);

export type EventIssueKind =
  | "unknown_outcome"
  | "missing_outcome"
  | "missing_location"
  | "missing_player"
  | "missing_period"
  | "duplicate_shot";

export interface EventIssue {
  eventId: string;
  matchId: string | null;
  eventType: string;
  kind: EventIssueKind;
  detail: string;
}

export interface DataQualityReport {
  totalEvents: number;
  /** Events whose recorded result has no verified football meaning. */
  unknownOutcome: number;
  missingOutcome: number;
  missingLocation: number;
  missingPlayer: number;
  missingPeriod: number;
  missingVideoTimestamp: number;
  duplicateShots: number;
  byKind: Record<EventIssueKind, number>;
  issues: EventIssue[];
}

const hasStart = (e: ValidatableEvent) => e.x_start != null && e.y_start != null;

/** Every classification/quality problem in a set of events. */
export function validateEvents(events: readonly ValidatableEvent[]): EventIssue[] {
  const issues: EventIssue[] = [];
  const push = (e: ValidatableEvent, kind: EventIssueKind, detail: string) =>
    issues.push({
      eventId: e.id,
      matchId: e.match_id ?? null,
      eventType: e.event_type ?? "",
      kind,
      detail,
    });

  for (const e of events) {
    const value = e.outcome ?? "";
    if (value === "") {
      if (isShotAttempt(e) && e.event_type !== "goal")
        push(e, "missing_outcome", "shot has no recorded result");
    } else if (!classifyOutcome(e.event_type, value).known) {
      push(e, "unknown_outcome", `result "${value}" has no defined meaning for ${e.event_type}`);
    }

    if (LOCATION_REQUIRED_TYPES.has(e.event_type ?? "") && !hasStart(e))
      push(e, "missing_location", "no pitch location recorded");

    if (PLAYER_REQUIRED_TYPES.has(e.event_type ?? "") && !e.player_id)
      push(e, "missing_player", "no player recorded");

    if (!e.period) push(e, "missing_period", "no match period recorded");
  }

  for (const dup of duplicateShotRows(events))
    push(dup, "duplicate_shot", "same shooting attempt already recorded as a shot");

  return issues;
}

const EMPTY_BY_KIND = (): Record<EventIssueKind, number> => ({
  unknown_outcome: 0,
  missing_outcome: 0,
  missing_location: 0,
  missing_player: 0,
  missing_period: 0,
  duplicate_shot: 0,
});

/** Summary suitable for a Data Quality panel. */
export function buildDataQualityReport(
  events: readonly ValidatableEvent[],
): DataQualityReport {
  const issues = validateEvents(events);
  const byKind = EMPTY_BY_KIND();
  for (const i of issues) byKind[i.kind] += 1;

  let missingVideoTimestamp = 0;
  for (const e of events) if (e.video_start_ms == null) missingVideoTimestamp++;

  return {
    totalEvents: events.length,
    unknownOutcome: byKind.unknown_outcome,
    missingOutcome: byKind.missing_outcome,
    missingLocation: byKind.missing_location,
    missingPlayer: byKind.missing_player,
    missingPeriod: byKind.missing_period,
    missingVideoTimestamp,
    duplicateShots: byKind.duplicate_shot,
    byKind,
    issues,
  };
}
