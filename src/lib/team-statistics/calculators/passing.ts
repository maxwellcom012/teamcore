// Passing detail: pass types, progression and creation.
//
// Definitions are shared, never local:
//  * pass family + success/decided semantics  → action-taxonomy
//  * progression threshold (15 units towards goal) → player-analysis metrics,
//    the same constant the Player Profile and the event maps use
//  * coordinates are already oriented by the engine context (we attack +x), so
//    "forward" means the same thing here as on every map.
//
// Passes without a tagged result stay OUT of accuracy denominators, and
// progression is only measured on passes that actually have both ends tagged —
// a missing end point is reported as unmeasurable, never as "not progressive".

import { passTotals } from "@/lib/matches/action-taxonomy";
import { isSuccessOutcome } from "@/lib/matches/outcome-classification";
import { PROGRESSIVE_GAIN } from "@/lib/player-analysis/core/metrics";
import { registerTeamStatistic } from "../registry/statistic-registry";
import type { TeamStatisticEventRow } from "../core/statistic-types";
import { countSuccessful, countType, ofType, ownEvents, ratio } from "./_helpers";

const hasBothEnds = (e: TeamStatisticEventRow) =>
  e.x_start != null && e.x_end != null;

const isProgressive = (e: TeamStatisticEventRow) =>
  hasBothEnds(e) && (e.x_end as number) - (e.x_start as number) >= PROGRESSIVE_GAIN;

const PASS_LIKE = ["pass", "pass_key", "cross", "through_ball", "long_ball"];

registerTeamStatistic({
  id: "progressive_passes",
  label: "Progressive Passes",
  category: "passing",
  description: `Successful passes advancing the ball ${PROGRESSIVE_GAIN}+ units towards goal. Passes without a tagged end point cannot be measured and are excluded.`,
  compute: (ctx) => {
    const passes = ofType(ownEvents(ctx.events), ...PASS_LIKE);
    const measurable = passes.filter(hasBothEnds);
    if (measurable.length === 0) return null;
    return measurable.filter((e) => isSuccessOutcome(e) && isProgressive(e)).length;
  },
});

registerTeamStatistic({
  id: "progressive_pass_share",
  label: "Progressive Pass Share",
  category: "passing",
  unit: "%",
  perMatch: false,
  description:
    "Progressive share of the successful passes that have both ends tagged.",
  compute: (ctx) => {
    const passes = ofType(ownEvents(ctx.events), ...PASS_LIKE).filter(
      (e) => hasBothEnds(e) && isSuccessOutcome(e),
    );
    return ratio(passes.filter(isProgressive).length, passes.length);
  },
});

registerTeamStatistic({
  id: "key_passes",
  label: "Key Passes",
  category: "creation",
  compute: (ctx) => countType(ownEvents(ctx.events), "pass_key"),
});

registerTeamStatistic({
  id: "through_balls",
  label: "Through Balls",
  category: "creation",
  compute: (ctx) => countType(ownEvents(ctx.events), "through_ball"),
});

registerTeamStatistic({
  id: "crosses",
  label: "Crosses",
  category: "creation",
  compute: (ctx) => countType(ownEvents(ctx.events), "cross"),
});

registerTeamStatistic({
  id: "crosses_completed",
  label: "Crosses Completed",
  category: "creation",
  compute: (ctx) => countSuccessful(ownEvents(ctx.events), "cross"),
});

registerTeamStatistic({
  id: "cross_completion",
  label: "Cross Completion",
  category: "creation",
  unit: "%",
  perMatch: false,
  compute: (ctx) => passTotals(ofType(ownEvents(ctx.events), "cross")).accuracy,
});

registerTeamStatistic({
  id: "long_passes",
  label: "Long Passes",
  category: "passing",
  compute: (ctx) => countType(ownEvents(ctx.events), "long_ball"),
});

registerTeamStatistic({
  id: "long_pass_completion",
  label: "Long Pass Completion",
  category: "passing",
  unit: "%",
  perMatch: false,
  compute: (ctx) => passTotals(ofType(ownEvents(ctx.events), "long_ball")).accuracy,
});

registerTeamStatistic({
  id: "dribbles",
  label: "Dribbles / Carries",
  category: "possession",
  compute: (ctx) => countType(ownEvents(ctx.events), "dribble"),
});

registerTeamStatistic({
  id: "dribbles_successful",
  label: "Dribbles Completed",
  category: "possession",
  compute: (ctx) => countSuccessful(ownEvents(ctx.events), "dribble"),
});

registerTeamStatistic({
  id: "dribble_success_rate",
  label: "Dribble Success Rate",
  category: "possession",
  unit: "%",
  perMatch: false,
  compute: (ctx) => {
    const dribbles = ofType(ownEvents(ctx.events), "dribble");
    const decided = dribbles.filter(
      (e) => e.outcome === "successful" || e.outcome === "unsuccessful",
    );
    return ratio(decided.filter(isSuccessOutcome).length, decided.length);
  },
});
