import { registerMetric } from "../core/metric-registry";
import { meanBy } from "./_stats-helpers";

registerMetric({
  id: "average_lateral_events",
  label: "Average Lateral Events",
  category: "possession",
  tags: ["intelligence"],
  description: "Mean number of lateral events per possession.",
  compute: (ctx) => ({
    metricId: "average_lateral_events",
    label: "Average Lateral Events",
    category: "possession",
    total: ctx.possessions.length,
    value: meanBy(ctx.possessions, (p) => p.lateralEvents),
  }),
});
