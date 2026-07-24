import { registerMetric } from "../core/metric-registry";
import { meanBy } from "./_stats-helpers";

registerMetric({
  id: "average_distance_to_goal",
  label: "Average Distance To Goal",
  category: "possession",
  tags: ["territory"],
  description: "Mean start-position distance to the opponent goal.",
  compute: (ctx) => {
    const val = meanBy(ctx.pairs, (p) => p.context.distanceToGoalStart);
    return {
      metricId: "average_distance_to_goal",
      label: "Average Distance To Goal",
      category: "possession",
      total: ctx.pairs.length,
      value: val,
    };
  },
});
