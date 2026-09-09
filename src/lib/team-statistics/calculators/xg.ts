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
  // denominator here matches the shot count shown everywhere else.
  const located = dedupeShotEvents(
    shots.filter((s) => (s.side ?? "own") === "own"),
  ).filter((s) => s.x_start != null && s.y_start != null);
  const summary = summariseTeamXG(shots, {
    matches: ctx.totalMatches,
    minutes: ctx.totalMinutes,
  });
  return { summary, locatedShots: located.length };
}

registerTeamStatistic({
  id: "xg_for",
  label: "xG",
  category: "attacking",
  description:
    "Expected goals from our shots, summed from the shared per-shot model. Shots without a location contribute nothing and are reported instead of guessed.",
  compute: (ctx) => {
    const { summary, locatedShots } = teamXg(ctx);
    return locatedShots === 0 ? null : summary.xgFor;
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
  description: "Average chance quality: xG divided by the shots that produced it.",
  compute: (ctx) => {
    const { summary, locatedShots } = teamXg(ctx);
    if (locatedShots === 0) return null;
    return summary.xgFor / locatedShots;
  },
});

registerTeamStatistic({
  id: "goals_minus_xg",
  label: "Goals − xG",
  category: "attacking",
  perMatch: false,
  description: "Finishing versus chance quality. Positive = out-performing xG.",
  compute: (ctx) => {
    const { summary, locatedShots } = teamXg(ctx);
    return locatedShots === 0 ? null : summary.goals - summary.xgFor;
  },
});
