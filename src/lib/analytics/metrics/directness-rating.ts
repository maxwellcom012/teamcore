import { registerMetric } from "../core/metric-registry";
import { meanBy } from "./_stats-helpers";

// Directness Rating = mean signed vertical gain per event across all events.
// Heuristic composite of team-level progression tempo.
registerMetric({
  id: "directness_rating",
  label: "Directness Rating",
  category: "possession",
  tags: ["style", "progression"],
  description: "Mean signed forward gain per event across the match.",
  compute: (ctx) => ({
    metricId: "directness_rating",
    label: "Directness Rating",
    category: "possession",
    total: ctx.pairs.length,
    value: meanBy(ctx.pairs, (p) => p.context.distanceGain),
    meta: { heuristic: true },
  }),
});
