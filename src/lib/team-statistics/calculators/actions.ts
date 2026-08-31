// Possession-independent action counts: passes and shots.
//
// Outcome values follow the DB enum `match_event_outcome`:
// "successful" | "unsuccessful" | "neutral".
//
// * Total passes  = own-side pass-family events (pass, pass_key, cross,
//                   through_ball, long_ball)
// * Successful    = pass-family events with outcome === "successful"
// * Pass accuracy = successful / decided (successful + unsuccessful)
// * Shots         = own-side shot events (any outcome). Goals are also
//                   treated as shots for teams that only record the goal.
// * Shots on tgt  = shots with outcome "successful", plus goals.

import {
  isGoalEvent,
  isShotAttempt,
  isShotOnTarget,
  isShotOutcomeKnown,
} from "@/lib/matches/outcome-classification";
import { registerTeamStatistic } from "../registry/statistic-registry";
import type { TeamStatisticEventRow } from "../core/statistic-types";

const PASS_TYPES = new Set(["pass", "pass_key", "cross", "through_ball", "long_ball"]);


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

const isPass = (e: TeamStatisticEventRow) => PASS_TYPES.has(e.event_type);

registerTeamStatistic({
  id: "total_passes",
  label: "Total Passes",
  category: "possession",
  compute: (ctx) => ownEvents(ctx.events, isPass),
});

registerTeamStatistic({
  id: "successful_passes",
  label: "Successful Passes",
  category: "possession",
  compute: (ctx) => ownEvents(ctx.events, (e) => isPass(e) && e.outcome === "successful"),
});

registerTeamStatistic({
  id: "pass_accuracy",
  label: "Pass Accuracy",
  category: "possession",
  unit: "%",
  perMatch: false,
  compute: (ctx) => {
    const ok = ownEvents(ctx.events, (e) => isPass(e) && e.outcome === "successful");
    const bad = ownEvents(ctx.events, (e) => isPass(e) && e.outcome === "unsuccessful");
    const decided = ok + bad;
    return decided > 0 ? (ok / decided) * 100 : 0;
  },
});

// Shot metrics read the configured outcome taxonomy (Goal / On Target /
// Off Target / Blocked, plus verified legacy values) instead of assuming a
// generic successful/unsuccessful model.
registerTeamStatistic({
  id: "shots",
  label: "Shots",
  category: "attacking",
  compute: (ctx) => ownEvents(ctx.events, isShotAttempt),
});

registerTeamStatistic({
  id: "shots_on_target",
  label: "Shots On Target",
  category: "attacking",
  compute: (ctx) => ownEvents(ctx.events, isShotOnTarget),
});

registerTeamStatistic({
  id: "goals_scored_from_shots",
  label: "Goals (from shots)",
  category: "attacking",
  compute: (ctx) => ownEvents(ctx.events, (e) => isShotAttempt(e) && isGoalEvent(e)),
});

registerTeamStatistic({
  id: "shot_accuracy",
  label: "Shot Accuracy",
  category: "attacking",
  unit: "%",
  perMatch: false,
  compute: (ctx) => {
    // Denominator = shots with a verified result only. Legacy/unclassified
    // shots are never guessed into on/off target.
    const known = ownEvents(ctx.events, isShotOutcomeKnown);
    const onTarget = ownEvents(ctx.events, isShotOnTarget);
    return known > 0 ? (onTarget / known) * 100 : 0;
  },
});
