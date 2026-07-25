// Discipline calculators: yellow / red cards issued to the team.
//
// Scoped to events where `side === "own"`, i.e. our team. A red card is
// issued either directly or via a second yellow.

import { registerTeamStatistic } from "../registry/statistic-registry";
import type { TeamStatisticEventRow } from "../core/statistic-types";

function countOwnEvents(events: TeamStatisticEventRow[], types: string[]): number {
  const set = new Set(types);
  let n = 0;
  for (const e of events) {
    if (e.side !== "own") continue;
    if (set.has(e.event_type)) n++;
  }
  return n;
}

registerTeamStatistic({
  id: "yellow_cards",
  label: "Yellow Cards",
  category: "discipline",
  compute: (ctx) => countOwnEvents(ctx.events, ["yellow_card", "second_yellow"]),
});

registerTeamStatistic({
  id: "red_cards",
  label: "Red Cards",
  category: "discipline",
  compute: (ctx) => countOwnEvents(ctx.events, ["red_card", "second_yellow"]),
});
