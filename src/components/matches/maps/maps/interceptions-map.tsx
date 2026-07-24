import { registerMap } from "../map-engine/map-registry";
import { StartPointsLayer, SelectionLayer, BookmarksLayer } from "../map-engine/layers";
import { EVENT_COLOR_OVERRIDE } from "@/components/matches/tagging/event-colors";

registerMap({
  id: "interceptions-map",
  title: "Interceptions Map",
  description: "Where interceptions were made.",
  category: "defensive",
  eventTypes: ["interception"],
  legend: [{ label: "Interception", color: EVENT_COLOR_OVERRIDE.interception, shape: "dot" }],
  render: () => (
    <>
      <StartPointsLayer />
      <BookmarksLayer />
      <SelectionLayer />
    </>
  ),
});
