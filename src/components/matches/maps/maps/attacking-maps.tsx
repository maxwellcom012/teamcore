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
import { isProgressive, touchInBox } from "../map-engine/pitch-geometry";
import type { OverlayEvent } from "@/components/matches/tagging/event-selection";

import { CATEGORY_COLOR, OUTCOME_COLOR } from "@/components/matches/tagging/event-colors";
import { EVENT_DEFS } from "@/lib/matches/event-schema";

const ALL_TYPES = EVENT_DEFS.map((d) => d.type).filter(
  (t) => t !== "note" && t !== "possession_start" && t !== "possession_end",
);

registerMap({
  id: "heat-map",
  title: "Heat Map",
  description: "Action density across the pitch for the current filters.",
  category: "custom",
  eventTypes: ALL_TYPES,
  legend: [
    { label: "Low density", color: "#1d4ed8", shape: "dot" },
    { label: "Medium", color: "#22c55e", shape: "dot" },
    { label: "High", color: "#f97316", shape: "dot" },
    { label: "Peak", color: "#ef4444", shape: "dot" },
  ],
  render: () => (
    <>
      <HeatmapLayer />
      <BookmarksLayer />
      <SelectionLayer />
    </>
  ),
});

registerMap({
  id: "attacking-heat-map",
  title: "Attacking Heat Map",
  description: "Where our attacking actions concentrate in the final third.",
  category: "attacking",
  eventTypes: ["pass", "pass_key", "cross", "through_ball", "dribble", "shot", "goal", "penalty"],
  legend: [
    { label: "Low density", color: "#1d4ed8", shape: "dot" },
    { label: "High", color: "#f97316", shape: "dot" },
    { label: "Peak", color: "#ef4444", shape: "dot" },
  ],
  render: () => (
    <>
      <HeatmapLayer />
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
  eventTypes: ["pass", "pass_key", "cross", "through_ball", "dribble", "shot", "goal", "penalty"],
  filter: (e: OverlayEvent) => touchInBox(e),

  legend: [
    {
      label: "Successful",
      color: OUTCOME_COLOR.successful,
      shape: "dot",
      match: (e: OverlayEvent) => e.outcome === "successful",
    },
    {
      label: "Unsuccessful",
      color: OUTCOME_COLOR.unsuccessful,
      shape: "dot",
      match: (e: OverlayEvent) => e.outcome !== "successful",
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
      match: (e: OverlayEvent) => e.outcome === "successful",
    },
    {
      label: "Dispossessed",
      color: OUTCOME_COLOR.unsuccessful,
      shape: "arrow",
      match: (e: OverlayEvent) => e.outcome === "unsuccessful",
    },
    {
      label: "Progressive carry",
      color: CATEGORY_COLOR.attacking,
      shape: "arrow",
      match: (e: OverlayEvent) => isProgressive(e),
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
      match: (e: OverlayEvent) => e.outcome === "successful",
    },
    {
      label: "Duel lost",
      color: OUTCOME_COLOR.unsuccessful,
      shape: "dot",
      match: (e: OverlayEvent) => e.outcome === "unsuccessful",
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
