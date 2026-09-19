// Goalkeeper and set-piece visualizations. Presentation-only groupings of
// events that were already tagged: locations, deliveries, results and video
// come straight from the stored event. Where the taxonomy has no data (e.g. a
// corner delivery target that was never tagged) nothing is drawn or guessed.

import { registerMap } from "../map-engine/map-registry";
import {
  ArrowsLayer,
  DirectionLayer,
  SelectionLayer,
  BookmarksLayer,
  StartPointsLayer,
  EndPointsLayer,
  EventDetailLayer,
  DistributionLengthFilter,
  DISTRIBUTION_LENGTH_CHOICE,
  LONG_DELIVERY,
} from "../map-engine/layers";
import { eventLength } from "../map-engine/pitch-geometry";
import { CATEGORY_COLOR, EVENT_COLOR_OVERRIDE } from "@/components/matches/tagging/event-colors";
import type { OverlayEvent } from "@/components/matches/tagging/event-selection";

/** Length class of a tagged delivery; null when no end point was tagged. */
const isLong = (e: OverlayEvent): boolean | null => {
  const len = eventLength(e);
  return len == null ? null : len >= LONG_DELIVERY;
};

registerMap({
  id: "gk-distribution-map",
  title: "GK Distribution",
  description:
    "Goalkeeper distribution: goal kicks and clearances, split short/long from the tagged start and end points. Use the player filter for one keeper.",
  category: "goalkeeping",
  eventTypes: ["goal_kick", "clearance"],
  choices: [DISTRIBUTION_LENGTH_CHOICE],
  legend: [
    {
      label: "Goal kick",
      color: CATEGORY_COLOR.set_pieces,
      shape: "arrow",
      match: (e) => e.event_type === "goal_kick",
    },
    {
      label: "Long distribution",
      color: "#f97316",
      shape: "arrow",
      match: (e) => isLong(e) === true,
    },
    {
      label: "Short distribution",
      color: "#22c55e",
      shape: "arrow",
      match: (e) => isLong(e) === false,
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
      <DistributionLengthFilter>
        <ArrowsLayer />
        <StartPointsLayer />
        <EndPointsLayer />
        <BookmarksLayer />
        <SelectionLayer />
        <EventDetailLayer anchor="start" />
      </DistributionLengthFilter>
    </>
  ),
});

registerMap({
  id: "saves-map",
  title: "Saves",
  description:
    "Shot-stopping actions: where the save was made, where the shot came from when tagged, the result and the minute.",
  category: "goalkeeping",
  eventTypes: ["save"],
  legend: [
    {
      label: "Save",
      color: EVENT_COLOR_OVERRIDE.save,
      shape: "dot",
      match: (e) => e.event_type === "save",
    },
    {
      label: "Shot origin (when tagged)",
      color: EVENT_COLOR_OVERRIDE.save,
      shape: "line",
      match: (e) => e.x_end != null && e.y_end != null,
    },
  ],
  render: () => (
    <>
      <ArrowsLayer />
      <StartPointsLayer />
      <EndPointsLayer />
      <BookmarksLayer />
      <SelectionLayer />
      <EventDetailLayer anchor="start" />
    </>
  ),
});

registerMap({
  id: "corners-map",
  title: "Corners",
  description: "Attacking and defensive corners, with delivery targets where they were tagged.",
  category: "set_pieces",
  eventTypes: ["corner_won", "corner_conceded"],
  legend: [
    {
      label: "Attacking corner",
      color: CATEGORY_COLOR.set_pieces,
      shape: "arrow",
      match: (e) => e.event_type === "corner_won",
    },
    {
      label: "Defensive corner",
      color: CATEGORY_COLOR.other,
      shape: "arrow",
      match: (e) => e.event_type === "corner_conceded",
    },
    {
      label: "Positive result",
      color: "#22c55e",
      shape: "dot",
      match: (e) => e.outcome === "successful",
    },
    {
      label: "Negative result",
      color: "#ef4444",
      shape: "dot",
      match: (e) => e.outcome === "unsuccessful",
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
      <EventDetailLayer anchor="touch" />
    </>
  ),
});

registerMap({
  id: "throw-ins-map",
  title: "Throw-ins",
  description: "Throw-in restarts, their direction and the tagged result.",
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
      <EventDetailLayer anchor="start" />
    </>
  ),
});

registerMap({
  id: "goal-kicks-map",
  title: "Goal Kicks",
  description: "Goal kick restarts: starting location, direction, length and tagged result.",
  category: "set_pieces",
  eventTypes: ["goal_kick"],
  choices: [DISTRIBUTION_LENGTH_CHOICE],
  legend: [
    {
      label: "Long goal kick",
      color: "#f97316",
      shape: "arrow",
      match: (e) => isLong(e) === true,
    },
    {
      label: "Short goal kick",
      color: "#22c55e",
      shape: "arrow",
      match: (e) => isLong(e) === false,
    },
  ],
  render: () => (
    <>
      <DirectionLayer />
      <DistributionLengthFilter>
        <ArrowsLayer />
        <StartPointsLayer />
        <EndPointsLayer />
        <BookmarksLayer />
        <SelectionLayer />
        <EventDetailLayer anchor="start" />
      </DistributionLengthFilter>
    </>
  ),
});

registerMap({
  id: "free-kicks-map",
  title: "Free Kicks",
  description:
    "Free kick restarts: deliveries we played, fouls we won (attacking) and fouls we conceded (defensive), with location and result.",
  category: "set_pieces",
  eventTypes: ["free_kick", "foul_won", "foul_committed", "offside"],
  legend: [
    {
      label: "Free kick played",
      color: CATEGORY_COLOR.set_pieces,
      shape: "arrow",
      match: (e) => e.event_type === "free_kick",
    },
    {
      label: "Positive result",
      color: "#22c55e",
      shape: "dot",
      match: (e) => e.event_type === "free_kick" && e.outcome === "successful",
    },
    {
      label: "Negative result",
      color: "#ef4444",
      shape: "dot",
      match: (e) => e.event_type === "free_kick" && e.outcome === "unsuccessful",
    },
    {
      label: "Attacking (foul won)",
      color: CATEGORY_COLOR.set_pieces,
      shape: "dot",
      match: (e) => e.event_type === "foul_won",
    },
    {
      label: "Defensive (foul conceded)",
      color: CATEGORY_COLOR.other,
      shape: "dot",
      match: (e) => e.event_type === "foul_committed",
    },
    {
      label: "Offside",
      color: "#94a3b8",
      shape: "x",
      match: (e) => e.event_type === "offside",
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
      <EventDetailLayer anchor="start" />
    </>
  ),
});

