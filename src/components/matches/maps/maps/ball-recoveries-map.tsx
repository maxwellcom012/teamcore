import { RECOVERY_EVENT_TYPES } from "@/lib/matches/action-taxonomy";
import { registerMap } from "../map-engine/map-registry";
import { StartPointsLayer, SelectionLayer, BookmarksLayer } from "../map-engine/layers";
import { EVENT_COLOR_OVERRIDE } from "@/components/matches/tagging/event-colors";

registerMap({
  id: "ball-recoveries-map",
  title: "Ball Recoveries Map",
  description: "Turnovers won and interceptions — where possession was regained.",
  category: "defensive",
  eventTypes: RECOVERY_EVENT_TYPES,
  legend: [
    {
      label: "Turnover won",
      color: EVENT_COLOR_OVERRIDE.turnover_won,
      shape: "dot",
      match: (e) => e.event_type === "turnover_won",
    },
    {
      label: "Interception",
      color: EVENT_COLOR_OVERRIDE.interception,
      shape: "dot",
      match: (e) => e.event_type === "interception",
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
