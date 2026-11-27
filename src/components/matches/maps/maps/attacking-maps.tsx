import { isFailureOutcome, isSuccessOutcome } from "@/lib/matches/outcome-classification";
// Derived attacking visualizations (box entries, touches, dribbles) and the
// heatmap family. Presentation-only filters over existing tagged events.

import { registerMap } from "../map-engine/map-registry";
import {
  ArrowsLayer,
  DirectionLayer,
  SelectionLayer,
  BookmarksLayer,
  StartPointsLayer,
  EndPointsLayer,
  TouchPointsLayer,
  TouchHeatmapLayer,
  TOUCH_FAMILY_CHOICE,
  PitchLayer,
} from "../map-engine/layers";
import { touchInBox } from "../map-engine/pitch-geometry";
import { isProgressiveCarry } from "@/lib/player-analysis/core/metrics";
import type { OverlayEvent } from "@/components/matches/tagging/event-selection";

import { CATEGORY_COLOR, OUTCOME_COLOR } from "@/components/matches/tagging/event-colors";
import { EVENT_DEFS } from "@/lib/matches/event-schema";

const ALL_TYPES = EVENT_DEFS.map((d) => d.type).filter(
  (t) => t !== "note" && t !== "possession_start" && t !== "possession_end",
);

const HEAT_LEGEND = [
  { label: "Low density", color: "#1d4ed8", shape: "dot" as const },
  { label: "Medium", color: "#22c55e", shape: "dot" as const },
  { label: "High", color: "#f97316", shape: "dot" as const },
  { label: "Peak", color: "#ef4444", shape: "dot" as const },
];

registerMap({
  id: "heat-map",
  title: "Touch Heatmap",
  description: "Smoothed density of the actual touch locations for the current filters.",
  category: "custom",
  eventTypes: ALL_TYPES,
  legend: HEAT_LEGEND,
  choices: [TOUCH_FAMILY_CHOICE],
  render: () => (
    <>
      <TouchHeatmapLayer />
      {/* Markings redrawn above the density image so the pitch stays readable. */}
      <PitchLayer opacity={0.55} />
      <DirectionLayer />
      <BookmarksLayer />
      <SelectionLayer />
    </>
  ),
});

registerMap({
  id: "attacking-heat-map",
  title: "Attacking Heat Map",
  description: "Where our attacking touches concentrate on the way to goal.",
  category: "attacking",
  eventTypes: ["pass", "pass_key", "cross", "through_ball", "progressive_pass", "box_entry", "dribble", "shot", "goal", "penalty", "penalty_won"],
  legend: HEAT_LEGEND,
  choices: [TOUCH_FAMILY_CHOICE],
  render: () => (
    <>
      <TouchHeatmapLayer />
      <PitchLayer opacity={0.55} />
      <DirectionLayer />
      <BookmarksLayer />
      <SelectionLayer />
    </>
  ),
});

registerMap({
  id: "touches-in-box-map",
  title: "Touches in Box",
  description: "Ball actions whose touch point is inside the penalty area.",
  category: "attacking",
  frame: "half",
  eventTypes: ["pass", "pass_key", "cross", "through_ball", "progressive_pass", "box_entry", "dribble", "shot", "goal", "penalty", "penalty_won"],
  filter: (e: OverlayEvent) => touchInBox(e),

  legend: [
    {
      label: "Successful",
      color: OUTCOME_COLOR.successful,
      shape: "dot",
      match: (e: OverlayEvent) => isSuccessOutcome(e),
    },
    {
      label: "Unsuccessful",
      color: OUTCOME_COLOR.unsuccessful,
      shape: "dot",
      match: (e: OverlayEvent) => !isSuccessOutcome(e),
    },
  ],
  render: () => (
    <>
      <TouchPointsLayer />
      <BookmarksLayer />
      <SelectionLayer />
    </>
  ),
});

registerMap({
  id: "dribbles-map",
  title: "Dribbles & Carries",
  description: "Ball carries and take-ons with their travel direction.",
  category: "attacking",
  eventTypes: ["dribble"],
  legend: [
    {
      label: "Completed",
      color: OUTCOME_COLOR.successful,
      shape: "arrow",
      match: (e: OverlayEvent) => isSuccessOutcome(e),
    },
    {
      label: "Dispossessed",
      color: OUTCOME_COLOR.unsuccessful,
      shape: "arrow",
      match: (e: OverlayEvent) => isFailureOutcome(e),
    },
    {
      label: "Progressive carry",
      color: CATEGORY_COLOR.attacking,
      shape: "arrow",
      match: (e: OverlayEvent) =>
        isSuccessOutcome(e) && e.x_start != null && e.x_end != null &&
        isProgressiveCarry(e.x_start, e.y_start, e.x_end, e.y_end),
    },
  ],
  render: () => (
    <>
      <DirectionLayer />
      <ArrowsLayer />
      <StartPointsLayer />
      <EndPointsLayer />
      <BookmarksLayer />
      <SelectionLayer />
    </>
  ),
});

registerMap({
  id: "duels-map",
  title: "Duels & Aerials",
  description: "Ground and aerial duels contested across the pitch.",
  category: "defensive",
  eventTypes: ["duel", "aerial_duel"],
  legend: [
    {
      label: "Duel won",
      color: OUTCOME_COLOR.successful,
      shape: "dot",
      match: (e: OverlayEvent) => isSuccessOutcome(e),
    },
    {
      label: "Duel lost",
      color: OUTCOME_COLOR.unsuccessful,
      shape: "dot",
      match: (e: OverlayEvent) => isFailureOutcome(e),
    },
  ],
  render: () => (
    <>
      <StartPointsLayer />
      <BookmarksLayer />
      <SelectionLayer />
    </>
  ),
});
