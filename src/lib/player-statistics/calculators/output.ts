// Basic output calculators (goals, assists, cards, own goals).
//
// These are counted directly from `match_events`. An event counts toward a
// player when `event_type` matches AND `player_id` equals the player. Assists
// are recorded as their own event type in this project's schema; we count
// those instead of "related_player_id on a goal" to avoid double-counting.

import { registerStatistic } from "../registry/statistic-registry";
import type { StatisticEventRow } from "../core/statistic-types";

function countOwn(events: StatisticEventRow[], playerId: string, type: string): number {
  let n = 0;
  for (const e of events) {
    if (e.player_id === playerId && e.event_type === type) n++;
  }
  return n;
}

registerStatistic({
  id: "goals",
  label: "Goals",
  category: "attacking",
  compute: (ctx) => countOwn(ctx.events, ctx.playerId, "goal"),
});

registerStatistic({
  id: "assists",
  label: "Assists",
  category: "creation",
  compute: (ctx) => countOwn(ctx.events, ctx.playerId, "assist"),
});

registerStatistic({
  id: "yellow_cards",
  label: "Yellow Cards",
  category: "discipline",
  compute: (ctx) => {
    // Count both first yellows and second yellows toward the yellow-card total,
    // matching common football stat conventions.
    let n = 0;
    for (const e of ctx.events) {
      if (e.player_id !== ctx.playerId) continue;
      if (e.event_type === "yellow_card" || e.event_type === "second_yellow") n++;
    }
    return n;
  },
});

registerStatistic({
  id: "red_cards",
  label: "Red Cards",
  category: "discipline",
  compute: (ctx) => {
    // A red card is issued either directly or via a second yellow.
    let n = 0;
    for (const e of ctx.events) {
      if (e.player_id !== ctx.playerId) continue;
      if (e.event_type === "red_card" || e.event_type === "second_yellow") n++;
    }
    return n;
  },
});

registerStatistic({
  id: "own_goals",
  label: "Own Goals",
  category: "other",
  compute: (ctx) => countOwn(ctx.events, ctx.playerId, "own_goal"),
});
