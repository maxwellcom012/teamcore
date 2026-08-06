// Goalkeeper and set-piece visualizations. Presentation-only groupings of
// existing tagged events.

import { registerMap } from "../map-engine/map-registry";
import {
  ArrowsLayer,
  DirectionLayer,
  SelectionLayer,
  BookmarksLayer,
  StartPointsLayer,
  EndPointsLayer,
} from "../map-engine/layers";
import { CATEGORY_COLOR, EVENT_COLOR_OVERRIDE } from "@/components/matches/tagging/event-colors";

registerMap({
  id: "gk-distribution-map",
  title: "GK Distribution",
  description: "Goalkeeper distribution: goal kicks and clearances.",
  category: "goalkeeping",
  eventTypes: ["goal_kick", "clearance"],
  legend: [
    {
      label: "Goal kick",
      color: CATEGORY_COLOR.set_pieces,
      shape: "arrow",
      match: (e) => e.event_type === "goal_kick",
    },
    {
      label: "Clearance",
      color: EVENT_COLOR_OVERRIDE.clearance,
      shape: "dot",
      match: (e) => e.event_type === "clearance",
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
  id: "saves-map",
  title: "Saves",
  description: "Shot-stopping actions and their locations.",
  category: "goalkeeping",
  eventTypes: ["save"],
  legend: [
    {
      label: "Save",
      color: EVENT_COLOR_OVERRIDE.save,
      shape: "dot",
      match: (e) => e.event_type === "save",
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

registerMap({
  id: "corners-map",
  title: "Corners",
  description: "Corner deliveries won and conceded.",
  category: "set_pieces",
  eventTypes: ["corner_won", "corner_conceded"],
  legend: [
    {
      label: "Corner",
      color: CATEGORY_COLOR.set_pieces,
      shape: "arrow",
      match: (e) => e.event_type === "corner_won" || e.event_type === "corner_conceded",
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
  id: "throw-ins-map",
  title: "Throw-ins",
  description: "Throw-in restarts and their targets.",
  category: "set_pieces",
  eventTypes: ["throw_in"],
  legend: [
    {
      label: "Throw-in",
      color: CATEGORY_COLOR.set_pieces,
      shape: "arrow",
      match: (e) => e.event_type === "throw_in",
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
  id: "goal-kicks-map",
  title: "Goal Kicks",
  description: "Goal kick restarts and distribution length.",
  category: "set_pieces",
  eventTypes: ["goal_kick"],
  legend: [
    {
      label: "Goal kick",
      color: CATEGORY_COLOR.set_pieces,
      shape: "arrow",
      match: (e) => e.event_type === "goal_kick",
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
  id: "free-kicks-map",
  title: "Free Kicks",
  description: "Fouls won and conceded — free kick restart locations.",
  category: "set_pieces",
  eventTypes: ["foul_won", "foul_committed", "offside"],
  legend: [
    {
      label: "Foul won",
      color: CATEGORY_COLOR.set_pieces,
      shape: "dot",
      match: (e) => e.event_type === "foul_won",
    },
    {
      label: "Foul conceded",
      color: CATEGORY_COLOR.other,
      shape: "dot",
      match: (e) => e.event_type === "foul_committed",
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
