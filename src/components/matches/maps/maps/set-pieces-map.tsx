import { registerMap } from "../map-engine/map-registry";
import {
  StartPointsLayer,
  ArrowsLayer,
  SelectionLayer,
  BookmarksLayer,
} from "../map-engine/layers";
import { CATEGORY_COLOR } from "@/components/matches/tagging/event-colors";

registerMap({
  id: "set-pieces-map",
  title: "Set Pieces Map",
  description: "Corners, throw-ins, goal kicks and penalties.",
  category: "set_pieces",
  eventTypes: ["goal_kick", "throw_in", "corner_won", "corner_conceded", "penalty"],
  legend: [
    { label: "Set piece", color: CATEGORY_COLOR.set_pieces, shape: "dot" },
    { label: "Delivery", color: CATEGORY_COLOR.set_pieces, shape: "arrow" },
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
