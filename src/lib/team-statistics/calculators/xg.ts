// Team xG — the SUM of the same per-shot values the Player Profile uses.
// There is one xG model in the app (Team Core baseline location-based model)
// and one shot resolution: a goal tagged next to its shot is one shot, once.
//
// Shots without a usable location produce no xG at all (the model returns
// null), so xG is reported as unmeasurable rather than understated when no
// shot in the selection carries coordinates.

import { dedupeShotEvents, summariseTeamXG, type XgEvent } from "@/lib/analytics/xg";
import { isShotAttempt } from "@/lib/matches/outcome-classification";
import { registerTeamStatistic } from "../registry/statistic-registry";
import type { TeamStatisticContext } from "../core/statistic-types";

function teamXg(ctx: TeamStatisticContext) {
  const shots = ctx.events.filter(isShotAttempt) as unknown as XgEvent[];
  // Deduplicate first: a goal tagged beside its shot is ONE shot, so the
  // denominator here matches the shot count shown everywhere else. "Valued"
  // shots are the ones the model could price — a located shot or a penalty,
  // which is the SAME denominator the Attacking page uses.
  const own = dedupeShotEvents(shots.filter((s) => (s.side ?? "own") === "own"));
  const valuedShots = own.filter(
    (s) => (s.x_start != null && s.y_start != null) || s.event_type === "penalty",
  ).length;
  const summary = summariseTeamXG(shots, {
    matches: ctx.totalMatches,
    minutes: ctx.totalMinutes,
  });
  return { summary, valuedShots };
}

registerTeamStatistic({
  id: "xg_for",
  label: "xG",
  category: "attacking",
  description:
    "Expected goals from our shots, summed from the shared per-shot model. Shots without a location contribute nothing and are reported instead of guessed.",
  compute: (ctx) => {
    const { summary, valuedShots } = teamXg(ctx);
    return valuedShots === 0 ? null : summary.xgFor;
  },
});

registerTeamStatistic({
  id: "npxg_for",
  label: "Open-play xG (npxG)",
  category: "attacking",
  description:
    "Expected goals from every shot EXCEPT penalties. Penalties carry a fixed model value from the same spot, so removing them shows the real quality of the chances we created ourselves.",
  compute: (ctx) => {
    const { summary, valuedShots } = teamXg(ctx);
    return valuedShots === 0 ? null : summary.nonPenaltyXgFor;
  },
});

registerTeamStatistic({
  id: "penalty_xg_for",
  label: "Penalty xG",
  category: "attacking",
  description:
    "The part of our xG that comes from penalties only (fixed value per penalty). xG = Penalty xG + Open-play xG (npxG).",
  compute: (ctx) => {
    const { summary, valuedShots } = teamXg(ctx);
    return valuedShots === 0 ? null : summary.penaltyXgFor;
  },
});

registerTeamStatistic({
  id: "penalties_taken",
  label: "Penalties Taken",
  category: "attacking",
  description:
    "Penalties we took (scored, saved or missed). A missed penalty still counts as an attempt with xG but no goal.",
  compute: (ctx) => {
    const { summary } = teamXg(ctx);
    return summary.penaltyAttempts;
  },
});

registerTeamStatistic({
  id: "npxg_per_shot",
  label: "npxG per Shot",
  category: "attacking",
  perMatch: false,
  description:
    "Average quality of our non-penalty chances: npxG divided by the valued non-penalty shots.",
  compute: (ctx) => {
    const { summary, valuedShots } = teamXg(ctx);
    const nonPenaltyValued = valuedShots - summary.penaltyAttempts;
    if (nonPenaltyValued <= 0) return null;
    return summary.nonPenaltyXgFor / nonPenaltyValued;
  },
});


registerTeamStatistic({
  id: "xg_against",
  label: "xG Against",
  category: "defensive",
  description: "Expected goals from shots we faced, where the shot was tagged.",
  compute: (ctx) => {
    const { summary } = teamXg(ctx);
    return summary.shotsAgainst === 0 ? null : summary.xgAgainst;
  },
});

registerTeamStatistic({
  id: "xg_per_shot",
  label: "xG per Shot",
  category: "attacking",
  perMatch: false,
  description:
    "Average chance quality: xG divided by the shots the model could value (located shots and penalties).",
  compute: (ctx) => {
    const { summary, valuedShots } = teamXg(ctx);
    if (valuedShots === 0) return null;
    return summary.xgFor / valuedShots;
  },
});

registerTeamStatistic({
  id: "goals_minus_xg",
  label: "Goals − xG",
  category: "attacking",
  perMatch: false,
  description: "Finishing versus chance quality. Positive = out-performing xG.",
  compute: (ctx) => {
    const { summary, valuedShots } = teamXg(ctx);
    return valuedShots === 0 ? null : summary.goals - summary.xgFor;
  },
});
