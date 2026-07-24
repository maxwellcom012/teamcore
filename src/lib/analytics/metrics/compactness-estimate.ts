import { registerMetric } from "../core/metric-registry";
import { compactnessEstimate } from "./_shape-helpers";

registerMetric({
  id: "compactness_estimate",
  label: "Compactness Estimate",
  category: "possession",
  tags: ["shape", "heuristic"],
  description: "Distance between attacking and defensive line heights — smaller = more compact.",
  compute: (ctx) => ({
    metricId: "compactness_estimate",
    label: "Compactness Estimate",
    category: "possession",
    total: ctx.pairs.length,
    value: compactnessEstimate(ctx),
    meta: { heuristic: true },
  }),
});
