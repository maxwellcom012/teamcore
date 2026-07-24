import { registerMetric } from "../core/metric-registry";

registerMetric({
  id: "final_third_sequences",
  label: "Final Third Sequences",
  category: "attacking",
  tags: ["chance_creation", "territory"],
  description: "Possessions that reached the final third at least once.",
  compute: (ctx) => ({
    metricId: "final_third_sequences",
    label: "Final Third Sequences",
    category: "attacking",
    total: ctx.possessions.filter((p) => p.reachedFinalThird).length,
  }),
});
