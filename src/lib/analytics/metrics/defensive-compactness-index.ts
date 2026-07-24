import { registerMetric } from "../core/metric-registry";
import { compactnessEstimate } from "./_shape-helpers";

// Team-Style rendering of the compactness heuristic. Distinct id from
// `compactness_estimate` so the two contracts co-exist.
registerMetric({
  id: "defensive_compactness_index",
  label: "Defensive Compactness Index",
  category: "defensive",
  tags: ["style", "shape", "heuristic"],
  description: "Distance between attacking and defensive line heights (smaller = more compact).",
  compute: (ctx) => ({
    metricId: "defensive_compactness_index",
    label: "Defensive Compactness Index",
    category: "defensive",
    total: ctx.pairs.length,
    value: compactnessEstimate(ctx),
    meta: { heuristic: true },
  }),
});
