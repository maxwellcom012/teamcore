import { registerMetric } from "../core/metric-registry";
import { meanBy } from "./_stats-helpers";

registerMetric({
  id: "average_forward_events",
  label: "Average Forward Events",
  category: "possession",
  tags: ["intelligence", "progression"],
  description: "Mean number of forward events per possession.",
  compute: (ctx) => ({
    metricId: "average_forward_events",
    label: "Average Forward Events",
    category: "possession",
    total: ctx.possessions.length,
    value: meanBy(ctx.possessions, (p) => p.forwardEvents),
  }),
});
