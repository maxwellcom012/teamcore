// Possession-independent action counts: passes, shots and ball recovery.
//
// Nothing is defined locally: the pass family, the shot family, success/failure
// meaning, de-duplication and the accuracy formula all come from the shared
// engine, so Team, Player, Match and Visualization always report the same
// numbers for the same events.
//
// * Total passes  = own-side pass-family events (action-taxonomy)
// * Pass accuracy = successful / decided; untagged results stay out of the
//                   denominator instead of being guessed
// * Shots         = own-side shot-family rows after de-duplication, so a goal
//                   tagged next to its shot counts once
// * Shot accuracy = on target / shots with a verified result

import {
  isPassEvent,
  passTotals,
  recoveryTotals,
} from "@/lib/matches/action-taxonomy";
import { isShotAttempt } from "@/lib/matches/outcome-classification";
import { resolvedShotTotals } from "@/lib/matches/shot-resolution";
import { registerTeamStatistic } from "../registry/statistic-registry";
import type { TeamStatisticEventRow } from "../core/statistic-types";

const own = (events: TeamStatisticEventRow[]) => events.filter((e) => e.side === "own");

/** Our shooting attempts, de-duplicated by the shared resolver. */
const ownShotTotals = (events: TeamStatisticEventRow[]) =>
  resolvedShotTotals(own(events).filter(isShotAttempt));

const ownPassTotals = (events: TeamStatisticEventRow[]) => passTotals(own(events));

registerTeamStatistic({
  id: "total_passes",
  label: "Total Passes",
  category: "possession",
  compute: (ctx) => ownPassTotals(ctx.events).attempts,
});

registerTeamStatistic({
  id: "successful_passes",
  label: "Successful Passes",
  category: "possession",
  compute: (ctx) => ownPassTotals(ctx.events).successful,
});

registerTeamStatistic({
  id: "pass_accuracy",
  label: "Pass Accuracy",
  category: "possession",
  unit: "%",
  perMatch: false,
  compute: (ctx) => ownPassTotals(ctx.events).accuracy ?? 0,
});

registerTeamStatistic({
  id: "shots",
  label: "Shots",
  category: "attacking",
  compute: (ctx) => ownShotTotals(ctx.events).attempts,
});

registerTeamStatistic({
  id: "shots_on_target",
  label: "Shots On Target",
  category: "attacking",
  compute: (ctx) => ownShotTotals(ctx.events).onTarget,
});

registerTeamStatistic({
  id: "goals_scored_from_shots",
  label: "Goals (from shots)",
  category: "attacking",
  compute: (ctx) => ownShotTotals(ctx.events).goals,
});

registerTeamStatistic({
  id: "shot_accuracy",
  label: "Shot Accuracy",
  category: "attacking",
  unit: "%",
  perMatch: false,
  // Denominator = shots with a verified result only. Legacy or unmapped shot
  // results are never guessed into on/off target.
  compute: (ctx) => ownShotTotals(ctx.events).accuracy ?? 0,
});

// Ball recovery uses the shared definition: interceptions, tagged regains and
// won tackles, with the same regain never counted twice.
registerTeamStatistic({
  id: "ball_recoveries",
  label: "Ball Recoveries",
  category: "defensive",
  compute: (ctx) => recoveryTotals(own(ctx.events)).recoveries,
});

registerTeamStatistic({
  id: "interceptions",
  label: "Interceptions",
  category: "defensive",
  compute: (ctx) => recoveryTotals(own(ctx.events)).interceptions,
});

registerTeamStatistic({
  id: "tackles_won",
  label: "Tackles Won",
  category: "defensive",
  compute: (ctx) => recoveryTotals(own(ctx.events)).tacklesWon,
});

registerTeamStatistic({
  id: "ball_losses",
  label: "Ball Losses",
  category: "defensive",
  compute: (ctx) => recoveryTotals(own(ctx.events)).losses,
});

export { isPassEvent };
