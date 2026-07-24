import { registerMetric } from "../core/metric-registry";
import { mean } from "./_helpers";

registerMetric({
  id: "average_possession_events",
  label: "Average Possession Events",
  category: "possession",
  description: "Mean number of events per possession.",
  compute: (ctx) => ({
    metricId: "average_possession_events",
    label: "Average Possession Events",
    category: "possession",
    total: ctx.possessions.length,
    value: mean(ctx.possessions.map((p) => p.eventCount)),
  }),
});
