// Goalkeeper actions at team level.
//
// Goalkeeper identity is not stored on the event, so these are the tagged
// goalkeeping ACTIONS of the team, not an individual keeper's profile:
// saves, goal kicks, and the save rate against the shots we faced. Shots faced
// come from the opponent-side shot rows (situations against us), resolved by
// the same canonical shot resolver used everywhere.

import { isShotAttempt } from "@/lib/matches/outcome-classification";
import { resolvedShotTotals } from "@/lib/matches/shot-resolution";
import { registerTeamStatistic } from "../registry/statistic-registry";
import { countType, opponentEvents, ownEvents, ratio } from "./_helpers";

registerTeamStatistic({
  id: "saves",
  label: "Saves",
  category: "goalkeeping",
  compute: (ctx) => countType(ownEvents(ctx.events), "save", "penalty_save"),
});

registerTeamStatistic({
  id: "goalkeeper_actions",
  label: "Goalkeeper Actions",
  category: "goalkeeping",
  description:
    "Tagged saves, claims and goal kicks. Keeper distribution type is not tagged.",
  compute: (ctx) => countType(ownEvents(ctx.events), "save", "penalty_save", "claim", "goal_kick"),
});

registerTeamStatistic({
  id: "shots_faced",
  label: "Shots Faced",
  category: "goalkeeping",
  description:
    "Opponent shot attempts that were tagged. Matches where opponent shots were not tagged understate this — see Data Quality.",
  compute: (ctx) => {
    const faced = resolvedShotTotals(
      opponentEvents(ctx.events).filter(isShotAttempt),
    );
    return faced.attempts === 0 ? null : faced.attempts;
  },
});

registerTeamStatistic({
  id: "save_rate",
  label: "Save Rate",
  category: "goalkeeping",
  unit: "%",
  perMatch: false,
  description: "Saves against the tagged opponent shots on target.",
  compute: (ctx) => {
    const faced = resolvedShotTotals(
      opponentEvents(ctx.events).filter(isShotAttempt),
    );
    if (faced.onTarget === 0) return null;
    return ratio(
      countType(ownEvents(ctx.events), "save", "penalty_save"),
      faced.onTarget,
    );
  },
});

registerTeamStatistic({
  id: "penalty_saves",
  label: "Penalty Saves",
  category: "goalkeeping",
  description: "Tagged penalties saved by our goalkeeper.",
  compute: (ctx) => countType(ownEvents(ctx.events), "penalty_save"),
});
