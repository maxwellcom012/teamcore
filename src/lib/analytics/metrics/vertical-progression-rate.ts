import { registerMetric } from "../core/metric-registry";
import { meanBy } from "./_stats-helpers";

// Vertical Progression Rate = mean signed forward distance per event.
registerMetric({
  id: "vertical_progression_rate",
  label: "Vertical Progression Rate",
  category: "possession",
  tags: ["progression"],
  description: "Mean signed distance gained toward the opponent goal per event.",
  compute: (ctx) => ({
    metricId: "vertical_progression_rate",
    label: "Vertical Progression Rate",
    category: "possession",
    total: ctx.pairs.length,
    value: meanBy(ctx.pairs, (p) => p.context.distanceGain),
  }),
});
