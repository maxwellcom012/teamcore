import { registerMap } from "../map-engine/map-registry";
import { StartPointsLayer, SelectionLayer, BookmarksLayer } from "../map-engine/layers";
import { EVENT_COLOR_OVERRIDE } from "@/components/matches/tagging/event-colors";

registerMap({
  id: "clearances-map",
  title: "Clearances Map",
  description: "Defensive clearances.",
  category: "defensive",
  eventTypes: ["clearance"],
  legend: [
    {
      label: "Clearance",
      color: EVENT_COLOR_OVERRIDE.clearance,
      shape: "dot",
      match: (e) => e.event_type === "clearance",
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
