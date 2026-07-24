import { registerMetric } from "../core/metric-registry";

registerMetric({
  id: "possessions_reaching_final_third",
  label: "Possessions Reaching Final Third",
  category: "possession",
  tags: ["progression"],
  compute: (ctx) => ({
    metricId: "possessions_reaching_final_third",
    label: "Possessions Reaching Final Third",
    category: "possession",
    total: ctx.possessions.filter((p) => p.reachedFinalThird).length,
  }),
});
