// Advanced coach-facing calculators for the Player Compare Radar.
//
// All are counted from `match_events` restricted to the player as primary
// actor. Coordinates use the project's 150×100 pitch (opponent goal at
// x = 150). The opponent penalty box is x ≥ 132 and y ∈ [21.1, 78.9].

import {
  isShotAttempt,
  isShotOnTarget,
  isShotOutcomeKnown,
  isSuccessOutcome,
} from "@/lib/matches/outcome-classification";
import { resolveShotAttempts } from "@/lib/matches/shot-resolution";
import { registerStatistic } from "../registry/statistic-registry";
import type { StatisticEventRow } from "../core/statistic-types";

const NON_TOUCH_EVENTS = new Set<string>([
  "foul_won",
  "offside",
  "yellow_card",
  "red_card",
  "second_yellow",
  "substitution_in",
  "substitution_out",
  "possession_start",
  "possession_end",
  "note",
]);

function ownEvents(events: StatisticEventRow[], playerId: string): StatisticEventRow[] {
  return events.filter((e) => e.player_id === playerId);
}

/** One row per shooting attempt (shared resolver — no goal/shot double count). */
function ownShots(events: StatisticEventRow[], playerId: string): StatisticEventRow[] {
  return resolveShotAttempts(ownEvents(events, playerId).filter(isShotAttempt));
}

registerStatistic({
  id: "shots",
  label: "Shots",
  category: "attacking",
  compute: (ctx) => ownShots(ctx.events, ctx.playerId).length,
});

registerStatistic({
  id: "shots_on_target",
  label: "Shots On Target",
  category: "attacking",
  compute: (ctx) => ownShots(ctx.events, ctx.playerId).filter(isShotOnTarget).length,
});

registerStatistic({
  id: "shot_accuracy",
  label: "Shot Accuracy",
  category: "attacking",
  unit: "%",
  per90: false,
  compute: (ctx) => {
    const shots = ownShots(ctx.events, ctx.playerId);
    // Only shots with a verified football result feed the percentage.
    const known = shots.filter(isShotOutcomeKnown).length;
    const onTarget = shots.filter(isShotOnTarget).length;
    return known > 0 ? (onTarget / known) * 100 : 0;
  },
});

registerStatistic({
  id: "touches_in_box",
  label: "Touches in Box",
  category: "attacking",
  compute: (ctx) =>
    ownEvents(ctx.events, ctx.playerId).filter((e) => {
      if (NON_TOUCH_EVENTS.has(e.event_type)) return false;
      const x = e.x_start;
      const y = e.y_start;
      if (x == null || y == null) return false;
      return x >= 132 && y >= 21.1 && y <= 78.9;
    }).length,
});

registerStatistic({
  id: "touches",
  label: "Touches",
  category: "creation",
  compute: (ctx) =>
    ownEvents(ctx.events, ctx.playerId).filter(
      (e) => !NON_TOUCH_EVENTS.has(e.event_type),
    ).length,
});

registerStatistic({
  id: "dribbles_attempted",
  label: "Dribbles Attempted",
  category: "creation",
  compute: (ctx) =>
    ownEvents(ctx.events, ctx.playerId).filter((e) => e.event_type === "dribble")
      .length,
});

registerStatistic({
  id: "chances_created",
  label: "Chances Created",
  category: "creation",
  compute: (ctx) =>
    ownEvents(ctx.events, ctx.playerId).filter(
      (e) => e.event_type === "chance_created" || e.event_type === "assist",
    ).length,
});

registerStatistic({
  id: "aerials_won",
  label: "Aerials Won",
  category: "defensive",
  compute: (ctx) =>
    ownEvents(ctx.events, ctx.playerId).filter(
      (e) => e.event_type === "aerial_duel" && isSuccessOutcome(e),
    ).length,
});

registerStatistic({
  id: "possession_won",
  label: "Possession Won",
  category: "defensive",
  compute: (ctx) =>
    ownEvents(ctx.events, ctx.playerId).filter(
      (e) => e.event_type === "turnover_won",
    ).length,
});

registerStatistic({
  id: "defensive_actions",
  label: "Defensive Actions",
  category: "defensive",
  compute: (ctx) =>
    ownEvents(ctx.events, ctx.playerId).filter((e) =>
      e.event_type === "tackle" ||
      e.event_type === "interception" ||
      e.event_type === "clearance" ||
      e.event_type === "block",
    ).length,
});
