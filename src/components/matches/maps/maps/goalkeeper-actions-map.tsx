// Goalkeeper actions — every tagged keeper intervention on one map, with the
// shared detail language (minute, action, result, video availability).
// Nothing here is derived: only what was tagged is shown.

import { registerMap } from "../map-engine/map-registry";
import {
  StartPointsLayer,
  EndPointsLayer,
  SelectionLayer,
  BookmarksLayer,
  ArrowsLayer,
  DirectionLayer,
  EventDetailLayer,
} from "../map-engine/layers";
import { EVENT_COLOR_OVERRIDE } from "@/components/matches/tagging/event-colors";

registerMap({
  id: "goalkeeper-actions-map",
  title: "Goalkeeper Actions Map",
  description: "Saves, goal kicks and defensive interventions in the keeper area.",
  category: "goalkeeping",
  frame: "half",
  eventTypes: ["save", "goal_kick", "clearance"],
  legend: [
    {
      label: "Save",
      color: EVENT_COLOR_OVERRIDE.save,
      shape: "dot",
      match: (e) => e.event_type === "save",
    },
    {
      label: "Goal kick",
      color: "#84cc16",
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
      <EventDetailLayer anchor="start" />
    </>
  ),
});
