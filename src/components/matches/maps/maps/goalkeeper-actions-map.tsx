import { registerMap } from "../map-engine/map-registry";
import {
  StartPointsLayer,
  SelectionLayer,
  BookmarksLayer,
  ArrowsLayer,
} from "../map-engine/layers";
import { EVENT_COLOR_OVERRIDE } from "@/components/matches/tagging/event-colors";

registerMap({
  id: "goalkeeper-actions-map",
  title: "Goalkeeper Actions Map",
  description: "Saves, goal kicks and defensive interventions in the keeper area.",
  category: "goalkeeping",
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
      <ArrowsLayer />
      <StartPointsLayer />
      <BookmarksLayer />
      <SelectionLayer />
    </>
  ),
});
