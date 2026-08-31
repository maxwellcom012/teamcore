import { isGoalEvent, isShotOnTarget } from "@/lib/matches/outcome-classification";
import { registerMap } from "../map-engine/map-registry";
import {
  ShotArrowsLayer,
  DirectionLayer,
  SelectionLayer,
  BookmarksLayer,
  ShotPointsLayer,
  EndPointsLayer,
} from "../map-engine/layers";
import { OUTCOME_COLOR, EVENT_COLOR_OVERRIDE } from "@/components/matches/tagging/event-colors";

registerMap({
  id: "shot-map",
  title: "Shot Map",
  description: "Shots, goals, penalties and own goals with on/off target direction.",
  category: "attacking",
  frame: "half",
  eventTypes: ["shot", "goal", "penalty", "own_goal"],

  legend: [
    {
      label: "Goal",
      color: EVENT_COLOR_OVERRIDE.goal,
      shape: "dot",
      match: (e) => isGoalEvent(e),
    },
    {
      label: "On target",
      color: OUTCOME_COLOR.successful,
      shape: "arrow",
      match: (e) => e.event_type === "shot" && !isGoalEvent(e) && isShotOnTarget(e),
    },
    {
      label: "Off target",
      color: OUTCOME_COLOR.unsuccessful,
      shape: "arrow",
      match: (e) => e.event_type === "shot" && !isGoalEvent(e) && !isShotOnTarget(e),
    },
    {
      label: "Penalty",
      color: "#eab308",
      shape: "dot",
      match: (e) => e.event_type === "penalty",
    },
    {
      label: "Own goal",
      color: EVENT_COLOR_OVERRIDE.own_goal,
      shape: "x",
      match: (e) => e.event_type === "own_goal",
    },
  ],
  render: () => (
    <>
      <DirectionLayer />
      <ShotArrowsLayer />
      <ShotPointsLayer />
      <EndPointsLayer />
      <BookmarksLayer />
      <SelectionLayer />
    </>
  ),
});
