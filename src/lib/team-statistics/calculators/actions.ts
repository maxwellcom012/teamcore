// Possession-independent action counts: passes and shots.
//
// * Total passes  = own-side pass events
// * Successful    = own-side pass events with outcome === "success"
// * Shots         = own-side shot events (any outcome). We also treat
//                   goal-scoring events as shots for teams that only record
//                   goals without a preceding shot row.
// * Shots on tgt  = shots resulting in goal OR outcome === "on_target"
//                   OR outcome === "saved" (goalkeeper had to intervene).

import { registerTeamStatistic } from "../registry/statistic-registry";
import type { TeamStatisticEventRow } from "../core/statistic-types";

const SHOT_TYPES = new Set(["shot", "goal"]);
const ON_TARGET_OUTCOMES = new Set(["on_target", "saved", "goal"]);

function ownEvents(
  events: TeamStatisticEventRow[],
  predicate: (e: TeamStatisticEventRow) => boolean,
): number {
  let n = 0;
  for (const e of events) {
    if (e.side !== "own") continue;
    if (predicate(e)) n++;
  }
  return n;
}

registerTeamStatistic({
  id: "total_passes",
  label: "Total Passes",
  category: "possession",
  compute: (ctx) => ownEvents(ctx.events, (e) => e.event_type === "pass"),
});

registerTeamStatistic({
  id: "successful_passes",
  label: "Successful Passes",
  category: "possession",
  compute: (ctx) =>
    ownEvents(
      ctx.events,
      (e) => e.event_type === "pass" && e.outcome === "success",
    ),
});

registerTeamStatistic({
  id: "shots",
  label: "Shots",
  category: "attacking",
  compute: (ctx) => ownEvents(ctx.events, (e) => SHOT_TYPES.has(e.event_type)),
});

registerTeamStatistic({
  id: "shots_on_target",
  label: "Shots On Target",
  category: "attacking",
  compute: (ctx) =>
    ownEvents(
      ctx.events,
      (e) =>
        (e.event_type === "shot" && ON_TARGET_OUTCOMES.has(e.outcome)) ||
        e.event_type === "goal",
    ),
});
