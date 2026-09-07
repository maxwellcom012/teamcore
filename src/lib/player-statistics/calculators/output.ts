// Basic output calculators (goals, assists, cards, own goals).
//
// These are counted directly from `match_events`. An event counts toward a
// player when `event_type` matches AND `player_id` equals the player. Assists
// are recorded as their own event type in this project's schema; we count
// those instead of "related_player_id on a goal" to avoid double-counting.

import { isGoalEvent, isShotAttempt } from "@/lib/matches/outcome-classification";
import { resolveShotAttempts } from "@/lib/matches/shot-resolution";
import { registerStatistic } from "../registry/statistic-registry";
import type { StatisticEventRow } from "../core/statistic-types";

function countOwn(events: StatisticEventRow[], playerId: string, type: string): number {
  let n = 0;
  for (const e of events) {
    if (e.player_id === playerId && e.event_type === type) n++;
  }
  return n;
}

// Goals are read from resolved shooting attempts: a goal is the RESULT of a
// shot, so a shot row tagged "Goal" and a paired standalone goal row are the
// same goal counted once.
registerStatistic({
  id: "goals",
  label: "Goals",
  category: "attacking",
  compute: (ctx) =>
    resolveShotAttempts(
      ctx.events.filter((e) => e.player_id === ctx.playerId && isShotAttempt(e)),
    ).filter(isGoalEvent).length,
});

registerStatistic({
  id: "assists",
  label: "Assists",
  category: "creation",
  compute: (ctx) => countOwn(ctx.events, ctx.playerId, "assist"),
});


registerStatistic({
  id: "own_goals",
  label: "Own Goals",
  category: "other",
  compute: (ctx) => countOwn(ctx.events, ctx.playerId, "own_goal"),
});
