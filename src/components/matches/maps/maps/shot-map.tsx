import {
  isGoalEvent,
  isShotBlocked,
  isShotOnTarget,
} from "@/lib/matches/outcome-classification";
import { resolveShotAttempts } from "@/lib/matches/shot-resolution";
import { SHOT_TONE } from "@/components/analysis/shot-glyph";
import { registerMap } from "../map-engine/map-registry";
import {
  ShotArrowsLayer,
  DirectionLayer,
  SelectionLayer,
  BookmarksLayer,
  ShotPointsLayer,
} from "../map-engine/layers";
import { OUTCOME_COLOR, EVENT_COLOR_OVERRIDE } from "@/components/matches/tagging/event-colors";
import type { OverlayEvent } from "@/components/matches/tagging/event-selection";

const isShotEvent = (e: OverlayEvent) => e.event_type === "shot";

/**
 * Presentation only: mirror an attempt whose origin sits in our own half into
 * the attacking half, so the half-pitch framing shows every counted attempt.
 * The stored event is never changed.
 */
function foldIntoAttackingHalf(e: OverlayEvent): OverlayEvent {
  if (e.x_start == null || e.x_start >= 50) return e;
  const flip = (v: number | null | undefined) => (v == null ? v : 100 - v);
  return {
    ...e,
    x_start: flip(e.x_start) as number,
    y_start: flip(e.y_start),
    x_end: flip(e.x_end),
    y_end: flip(e.y_end),
  };
}


registerMap({
  id: "shot-map",
  title: "Shot Map",
  description: "Shots, goals, penalties and own goals with on/off target direction.",
  category: "attacking",
  // Single attacking half, the professional shot-map framing. Attempts tagged
  // in the other half (a mis-set period direction, or a very long shot) are
  // folded into this half below, so nothing the panel counts is cropped away.
  frame: "half",
  eventTypes: ["shot", "goal", "penalty", "own_goal"],
  // One marker per attempt — the same resolution the Shooting panel uses, so a
  // goal tagged alongside its shot is drawn once, not twice. Own goals are not
  // shooting attempts, so resolution ignores them: they are re-attached here so
  // the map still draws every event its legend advertises.
  dedupe: (events) =>
    [
      ...resolveShotAttempts(events),
      ...events.filter((e) => e.event_type === "own_goal"),
    ].map(foldIntoAttackingHalf),



  legend: [
    {
      label: "Goal",
      color: SHOT_TONE.goal,
      shape: "goal",
      match: (e) => isGoalEvent(e) && e.event_type !== "own_goal",
    },
    {
      label: "On target",
      color: SHOT_TONE.on_target,
      shape: "dot",
      match: (e) => isShotEvent(e) && !isGoalEvent(e) && !isShotBlocked(e) && isShotOnTarget(e),
    },
    {
      label: "Off target",
      color: SHOT_TONE.off_target,
      shape: "arrow",
      match: (e) => isShotEvent(e) && !isGoalEvent(e) && !isShotBlocked(e) && !isShotOnTarget(e),
    },
    {
      label: "Blocked",
      color: SHOT_TONE.blocked,
      shape: "x",
      match: (e) => isShotEvent(e) && !isGoalEvent(e) && isShotBlocked(e),
    },
    {
      label: "Penalty",
      color: SHOT_TONE.blocked,
      shape: "dot",
      match: (e) => e.event_type === "penalty",
    },
    {
      label: "Own goal",
      color: EVENT_COLOR_OVERRIDE.own_goal,
      shape: "x",
      match: (e) => e.event_type === "own_goal",
    },
  ],
  render: () => (
    <>
      <DirectionLayer />
      <ShotArrowsLayer />
      <ShotPointsLayer xgLabel />
      <BookmarksLayer />
      <SelectionLayer />
    </>
  ),
});
