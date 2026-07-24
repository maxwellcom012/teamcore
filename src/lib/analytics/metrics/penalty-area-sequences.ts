import { registerMetric } from "../core/metric-registry";

registerMetric({
  id: "penalty_area_sequences",
  label: "Penalty Area Sequences",
  category: "attacking",
  tags: ["chance_creation", "territory"],
  description: "Possessions that reached the opponent's penalty area at least once.",
  compute: (ctx) => ({
    metricId: "penalty_area_sequences",
    label: "Penalty Area Sequences",
    category: "attacking",
    total: ctx.possessions.filter((p) => p.reachedPenaltyArea).length,
  }),
});
