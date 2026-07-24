import { registerMetric } from "../core/metric-registry";
import { teamWidthEstimate } from "./_shape-helpers";

registerMetric({
  id: "team_width_estimate",
  label: "Team Width Estimate",
  category: "possession",
  tags: ["shape", "heuristic"],
  description: "Standard deviation of event X positions — a proxy for team width.",
  compute: (ctx) => ({
    metricId: "team_width_estimate",
    label: "Team Width Estimate",
    category: "possession",
    total: ctx.pairs.length,
    value: teamWidthEstimate(ctx),
    meta: { heuristic: true },
  }),
});
