// Passing calculators — counted from `match_events` where the player is the
// primary actor. Outcome values follow the DB enum `match_event_outcome`:
// "successful" | "unsuccessful" | "neutral".

import { isFailureOutcome, isSuccessOutcome } from "@/lib/matches/outcome-classification";
import { registerStatistic } from "../registry/statistic-registry";
import type { StatisticEventRow } from "../core/statistic-types";

const PASS_TYPES = new Set(["pass", "pass_key", "cross", "through_ball", "long_ball"]);

function ownPasses(events: StatisticEventRow[], playerId: string): StatisticEventRow[] {
  return events.filter((e) => e.player_id === playerId && PASS_TYPES.has(e.event_type));
}

registerStatistic({
  id: "total_passes",
  label: "Total Passes",
  category: "creation",
  compute: (ctx) => ownPasses(ctx.events, ctx.playerId).length,
});

registerStatistic({
  id: "successful_passes",
  label: "Successful Passes",
  category: "creation",
  compute: (ctx) =>
    ownPasses(ctx.events, ctx.playerId).filter(isSuccessOutcome).length,
});

registerStatistic({
  id: "pass_accuracy",
  label: "Pass Accuracy",
  category: "creation",
  unit: "%",
  per90: false,
  compute: (ctx) => {
    const passes = ownPasses(ctx.events, ctx.playerId);
    const ok = passes.filter(isSuccessOutcome).length;
    const bad = passes.filter(isFailureOutcome).length;
    const decided = ok + bad;
    return decided > 0 ? (ok / decided) * 100 : 0;
  },
});
