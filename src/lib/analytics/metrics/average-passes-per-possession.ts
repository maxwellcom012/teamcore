import { registerMetric } from "../core/metric-registry";
import { meanBy } from "./_stats-helpers";

registerMetric({
  id: "average_passes_per_possession",
  label: "Average Passes Per Possession",
  category: "possession",
  tags: ["style"],
  description: "Mean number of passes per possession.",
  compute: (ctx) => ({
    metricId: "average_passes_per_possession",
    label: "Average Passes Per Possession",
    category: "possession",
    total: ctx.possessions.length,
    value: meanBy(ctx.possessions, (p) => p.passCount),
  }),
});
