import { registerMetric } from "../core/metric-registry";
import { averageTeamHeight } from "./_shape-helpers";

registerMetric({
  id: "average_team_height",
  label: "Average Team Height",
  category: "possession",
  tags: ["shape", "heuristic"],
  description: "Mean Y across all events — a proxy for overall team height.",
  compute: (ctx) => ({
    metricId: "average_team_height",
    label: "Average Team Height",
    category: "possession",
    total: ctx.pairs.length,
    value: averageTeamHeight(ctx),
    meta: { heuristic: true },
  }),
});
