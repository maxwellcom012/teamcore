import { registerMetric } from "../core/metric-registry";

registerMetric({
  id: "possessions_reaching_penalty_area",
  label: "Possessions Reaching Penalty Area",
  category: "possession",
  tags: ["progression", "chance_creation"],
  compute: (ctx) => ({
    metricId: "possessions_reaching_penalty_area",
    label: "Possessions Reaching Penalty Area",
    category: "possession",
    total: ctx.possessions.filter((p) => p.reachedPenaltyArea).length,
  }),
});
