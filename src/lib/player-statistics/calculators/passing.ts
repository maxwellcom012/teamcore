// Passing calculators — counted from `match_events` where the player is the
// primary actor. The pass family, the meaning of each result and the accuracy
// denominator all come from the shared action taxonomy, so Player, Team, Match
// and Visualization always report the same numbers for the same events.

import { isPassEvent, passTotals } from "@/lib/matches/action-taxonomy";
import { registerStatistic } from "../registry/statistic-registry";
import type { StatisticEventRow } from "../core/statistic-types";

function ownPasses(events: StatisticEventRow[], playerId: string): StatisticEventRow[] {
  return events.filter((e) => e.player_id === playerId && isPassEvent(e));
}

registerStatistic({
  id: "total_passes",
  label: "Total Passes",
  category: "creation",
  compute: (ctx) => passTotals(ownPasses(ctx.events, ctx.playerId)).attempts,
});

registerStatistic({
  id: "successful_passes",
  label: "Successful Passes",
  category: "creation",
  compute: (ctx) => passTotals(ownPasses(ctx.events, ctx.playerId)).successful,
});

registerStatistic({
  id: "pass_accuracy",
  label: "Pass Accuracy",
  category: "creation",
  unit: "%",
  per90: false,
  // Successful / decided × 100. Untagged results stay out of the denominator
  // instead of being guessed; 0 is reported when nothing is measurable.
  compute: (ctx) => passTotals(ownPasses(ctx.events, ctx.playerId)).accuracy ?? 0,
});
