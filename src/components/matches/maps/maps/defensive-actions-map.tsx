import { registerMap } from "../map-engine/map-registry";
import { StartPointsLayer, SelectionLayer, BookmarksLayer } from "../map-engine/layers";
import { CATEGORY_COLOR, EVENT_COLOR_OVERRIDE } from "@/components/matches/tagging/event-colors";

registerMap({
  id: "defensive-actions-map",
  title: "Defensive Actions Map",
  description: "Tackles, interceptions, clearances and blocks.",
  category: "defensive",
  eventTypes: ["tackle", "interception", "clearance", "block", "second_ball", "error_leading_to_shot"],
  legend: [
    { label: "Second ball", color: "#38bdf8", shape: "dot", match: (e) => e.event_type === "second_ball" },
    { label: "Error → shot", color: "#ef4444", shape: "x", match: (e) => e.event_type === "error_leading_to_shot" },
    {
      label: "Tackle",
      color: CATEGORY_COLOR.defensive,
      shape: "dot",
      match: (e) => e.event_type === "tackle",
    },
    {
      label: "Interception",
      color: EVENT_COLOR_OVERRIDE.interception,
      shape: "dot",
      match: (e) => e.event_type === "interception",
    },
    {
      label: "Clearance",
      color: EVENT_COLOR_OVERRIDE.clearance,
      shape: "dot",
      match: (e) => e.event_type === "clearance",
    },
    {
      label: "Block",
      color: CATEGORY_COLOR.defensive,
      shape: "dot",
      match: (e) => e.event_type === "block",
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
