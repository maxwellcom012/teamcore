import { registerMap } from "../map-engine/map-registry";
import {
  ArrowsLayer,
  DirectionLayer,
  SelectionLayer,
  BookmarksLayer,
  StartPointsLayer,
} from "../map-engine/layers";
import { CATEGORY_COLOR, OUTCOME_COLOR } from "@/components/matches/tagging/event-colors";

registerMap({
  id: "pass-map",
  title: "Pass Map",
  description: "Passing actions with direction, origin and destination.",
  category: "passing",
  eventTypes: ["pass", "pass_key", "cross", "through_ball", "long_ball"],
  legend: [
    { label: "Successful", color: OUTCOME_COLOR.successful, shape: "arrow" },
    { label: "Unsuccessful", color: OUTCOME_COLOR.unsuccessful, shape: "arrow" },
    { label: "Long ball", color: CATEGORY_COLOR.passing, shape: "dashed" },
  ],
  render: () => (
    <>
      <DirectionLayer />
      <ArrowsLayer />
      <StartPointsLayer />
      <BookmarksLayer />
      <SelectionLayer />
    </>
  ),
});
