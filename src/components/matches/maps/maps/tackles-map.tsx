import { registerMap } from "../map-engine/map-registry";
import { StartPointsLayer, SelectionLayer, BookmarksLayer } from "../map-engine/layers";
import { CATEGORY_COLOR, OUTCOME_COLOR } from "@/components/matches/tagging/event-colors";

registerMap({
  id: "tackles-map",
  title: "Tackles Map",
  description: "Tackles by outcome.",
  category: "defensive",
  eventTypes: ["tackle"],
  legend: [
    { label: "Won", color: OUTCOME_COLOR.successful, shape: "dot" },
    { label: "Lost", color: OUTCOME_COLOR.unsuccessful, shape: "dot" },
    { label: "Neutral", color: CATEGORY_COLOR.defensive, shape: "dot" },
  ],
  render: () => (
    <>
      <StartPointsLayer />
      <BookmarksLayer />
      <SelectionLayer />
    </>
  ),
});
