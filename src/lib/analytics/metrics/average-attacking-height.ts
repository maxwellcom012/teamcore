import { registerMetric } from "../core/metric-registry";
import { averageAttackingLineHeight } from "./_shape-helpers";

registerMetric({
  id: "average_attacking_height",
  label: "Average Attacking Height",
  category: "attacking",
  tags: ["shape", "heuristic"],
  description: "Mean Y of attacking-oriented actions — proxy for the attacking line height.",
  compute: (ctx) => ({
    metricId: "average_attacking_height",
    label: "Average Attacking Height",
    category: "attacking",
    total: ctx.pairs.length,
    value: averageAttackingLineHeight(ctx),
    meta: { heuristic: true },
  }),
});
