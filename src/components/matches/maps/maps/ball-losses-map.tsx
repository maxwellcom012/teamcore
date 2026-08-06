import { registerMap } from "../map-engine/map-registry";
import { StartPointsLayer, SelectionLayer, BookmarksLayer } from "../map-engine/layers";
import { EVENT_COLOR_OVERRIDE } from "@/components/matches/tagging/event-colors";

registerMap({
  id: "ball-losses-map",
  title: "Ball Losses Map",
  description: "Turnovers lost — where possession broke down.",
  category: "defensive",
  eventTypes: ["turnover_lost"],
  legend: [
    {
      label: "Turnover lost",
      color: EVENT_COLOR_OVERRIDE.turnover_lost,
      shape: "dot",
      match: (e) => e.event_type === "turnover_lost",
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
