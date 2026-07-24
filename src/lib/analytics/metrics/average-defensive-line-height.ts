import { registerMetric } from "../core/metric-registry";
import { averageDefensiveLineHeight } from "./_shape-helpers";

registerMetric({
  id: "average_defensive_line_height",
  label: "Average Defensive Line Height",
  category: "defensive",
  tags: ["shape", "heuristic"],
  description: "Mean Y of defensive actions — a proxy for defensive line height.",
  compute: (ctx) => {
    const val = averageDefensiveLineHeight(ctx);
    return {
      metricId: "average_defensive_line_height",
      label: "Average Defensive Line Height",
      category: "defensive",
      total: ctx.pairs.length,
      value: val,
      meta: { heuristic: true },
    };
  },
});
