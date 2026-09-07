import { registerMap } from "../map-engine/map-registry";
import { StartPointsLayer, SelectionLayer, BookmarksLayer } from "../map-engine/layers";
import { CATEGORY_COLOR, OUTCOME_COLOR } from "@/components/matches/tagging/event-colors";
import { isFailureOutcome, isSuccessOutcome } from "@/lib/matches/outcome-classification";

registerMap({
  id: "tackles-map",
  title: "Tackles Map",
  description: "Tackles by outcome.",
  category: "defensive",
  eventTypes: ["tackle"],
  legend: [
    {
      label: "Won",
      color: OUTCOME_COLOR.successful,
      shape: "dot",
      match: (e) => isSuccessOutcome(e),
    },
    {
      label: "Lost",
      color: OUTCOME_COLOR.unsuccessful,
      shape: "dot",
      match: (e) => isFailureOutcome(e),
    },
    {
      label: "Neutral",
      color: CATEGORY_COLOR.defensive,
      shape: "dot",
      match: (e) => !isSuccessOutcome(e) && !isFailureOutcome(e),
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
