import { isFailureOutcome, isSuccessOutcome } from "@/lib/matches/outcome-classification";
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
  eventTypes: ["pass", "pass_key", "cross", "through_ball", "long_ball", "progressive_pass", "box_entry"],
  legend: [
    {
      label: "Completed",
      color: OUTCOME_COLOR.successful,
      shape: "arrow",
      match: (e) => isSuccessOutcome(e),
    },
    {
      label: "Incomplete",
      color: OUTCOME_COLOR.unsuccessful,
      shape: "arrow",
      match: (e) => isFailureOutcome(e),
    },
    {
      label: "Long ball",
      color: CATEGORY_COLOR.passing,
      shape: "dashed",
      match: (e) => e.event_type === "long_ball",
    },
    {
      label: "Key pass",
      color: "#a855f7",
      shape: "arrow",
      match: (e) => e.event_type === "pass_key",
    },
    { label: "Cross", color: "#0ea5e9", shape: "arrow", match: (e) => e.event_type === "cross" },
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
