// Unified set-piece view — every tagged restart on one pitch, with the same
// selection, detail and video behaviour as the individual set-piece maps.

import { registerMap } from "../map-engine/map-registry";
import {
  StartPointsLayer,
  EndPointsLayer,
  ArrowsLayer,
  DirectionLayer,
  SelectionLayer,
  BookmarksLayer,
  EventDetailLayer,
} from "../map-engine/layers";
import { CATEGORY_COLOR } from "@/components/matches/tagging/event-colors";

registerMap({
  id: "set-pieces-map",
  title: "Set Pieces Map",
  description: "Corners, throw-ins, goal kicks, free kicks and penalties in one view.",
  category: "set_pieces",
  eventTypes: [
    "goal_kick",
    "throw_in",
    "corner_won",
    "corner_conceded",
    "penalty",
    "free_kick",
    "foul_won",
    "foul_committed",
  ],
  legend: [
    {
      label: "Attacking set piece",
      color: CATEGORY_COLOR.set_pieces,
      shape: "dot",
      match: (e) =>
        e.event_type === "corner_won" ||
        e.event_type === "free_kick" ||
        e.event_type === "foul_won" ||
        e.event_type === "penalty" ||
        e.event_type === "throw_in",
    },
    {
      label: "Defensive set piece",
      color: CATEGORY_COLOR.other,
      shape: "dot",
      match: (e) => e.event_type === "corner_conceded" || e.event_type === "foul_committed",
    },

    {
      label: "Restart / delivery",
      color: CATEGORY_COLOR.set_pieces,
      shape: "arrow",
      match: (e) => e.x_end != null && e.y_end != null,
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
