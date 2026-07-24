import { registerMetric } from "../core/metric-registry";
import { meanBy } from "./_stats-helpers";

registerMetric({
  id: "average_backward_events",
  label: "Average Backward Events",
  category: "possession",
  tags: ["intelligence"],
  description: "Mean number of backward events per possession.",
  compute: (ctx) => ({
    metricId: "average_backward_events",
    label: "Average Backward Events",
    category: "possession",
    total: ctx.possessions.length,
    value: meanBy(ctx.possessions, (p) => p.backwardEvents),
  }),
});
