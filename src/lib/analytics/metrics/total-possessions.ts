import { registerMetric } from "../core/metric-registry";

registerMetric({
  id: "total_possessions",
  label: "Total Possessions",
  category: "possession",
  tags: ["volume"],
  compute: (ctx) => ({
    metricId: "total_possessions",
    label: "Total Possessions",
    category: "possession",
    total: ctx.possessions.length,
  }),
});
