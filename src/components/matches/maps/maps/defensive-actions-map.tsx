import { registerMap } from "../map-engine/map-registry";
import { StartPointsLayer, SelectionLayer, BookmarksLayer } from "../map-engine/layers";
import { CATEGORY_COLOR, EVENT_COLOR_OVERRIDE } from "@/components/matches/tagging/event-colors";

registerMap({
  id: "defensive-actions-map",
  title: "Defensive Actions Map",
  description: "Tackles, interceptions, clearances and blocks.",
  category: "defensive",
  eventTypes: ["tackle", "interception", "clearance", "block"],
  legend: [
    { label: "Tackle", color: CATEGORY_COLOR.defensive, shape: "dot" },
    { label: "Interception", color: EVENT_COLOR_OVERRIDE.interception, shape: "dot" },
    { label: "Clearance", color: EVENT_COLOR_OVERRIDE.clearance, shape: "dot" },
  ],
  render: () => (
    <>
      <StartPointsLayer />
      <BookmarksLayer />
      <SelectionLayer />
    </>
  ),
});
