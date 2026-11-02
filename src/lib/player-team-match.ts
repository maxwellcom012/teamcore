import { createTeamStatisticsEngine, type TeamStatisticsDataset } from "@/lib/team-statistics";
import { shotsWithXG, type XgEvent } from "@/lib/analytics/xg";
import { classifyOutcome } from "@/lib/matches/outcome-classification";

/** Calculate with complete canonical inputs, then project anonymous output. */
export function playerTeamMatchSummary(dataset: TeamStatisticsDataset) {
  const engine = createTeamStatisticsEngine(dataset);
  const filters = { include_in_progress: true, include_unplayed: true };
  const context = engine.getContext(filters);
  const shots = shotsWithXG(context.events.filter(e => e.side === "own") as XgEvent[]).map(({ event, xg }) => ({
    x: event.x_start ?? null, y: event.y_start ?? null,
    result: classifyOutcome(event.event_type, event.outcome).shotResult,
    xg: xg.xg,
  }));
  return { statistics: engine.getTeamStatistics(filters), shots };
}