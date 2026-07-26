import { registerMap } from "../map-engine/map-registry";
import {
  ShotArrowsLayer,
  DirectionLayer,
  SelectionLayer,
  BookmarksLayer,
  StartPointsLayer,
  EndPointsLayer,
} from "../map-engine/layers";
import { OUTCOME_COLOR, EVENT_COLOR_OVERRIDE } from "@/components/matches/tagging/event-colors";

registerMap({
  id: "shot-map",
  title: "Shot Map",
  description: "Shots, goals, penalties and own goals with strike direction.",
  category: "attacking",
  eventTypes: ["shot", "goal", "penalty", "own_goal"],
  legend: [
    { label: "Goal", color: EVENT_COLOR_OVERRIDE.goal, shape: "dot" },
    { label: "Shot on target", color: OUTCOME_COLOR.successful, shape: "arrow" },
    { label: "Shot off target", color: OUTCOME_COLOR.unsuccessful, shape: "arrow" },
    { label: "Own goal", color: EVENT_COLOR_OVERRIDE.own_goal, shape: "x" },
  ],
  render: () => (
    <>
      <DirectionLayer />
      <ShotArrowsLayer />
      <StartPointsLayer />
      <EndPointsLayer />
      <BookmarksLayer />
      <SelectionLayer />
    </>
  ),
});
