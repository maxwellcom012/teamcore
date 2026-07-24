import { registerMetric } from "../core/metric-registry";
import { meanBy } from "./_stats-helpers";

registerMetric({
  id: "average_progression_per_possession",
  label: "Average Progression Per Possession",
  category: "possession",
  tags: ["progression"],
  description: "Mean total forward distance gained across possessions.",
  compute: (ctx) => ({
    metricId: "average_progression_per_possession",
    label: "Average Progression Per Possession",
    category: "possession",
    total: ctx.possessions.length,
    value: meanBy(ctx.possessions, (p) => p.totalDistanceGain),
  }),
});
