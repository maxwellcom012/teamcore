import { registerMetric } from "../core/metric-registry";
import { isPossessionSuccessful } from "./_possession-helpers";

registerMetric({
  id: "possession_success_rate",
  label: "Possession Success %",
  category: "possession",
  tags: ["efficiency"],
  description: "Fraction of possessions that reached the final third (0..1).",
  compute: (ctx) => {
    const total = ctx.possessions.length;
    const successful = ctx.possessions.filter(isPossessionSuccessful).length;
    const rate = total > 0 ? successful / total : undefined;
    return {
      metricId: "possession_success_rate",
      label: "Possession Success %",
      category: "possession",
      total,
      successful,
      unsuccessful: total - successful,
      successRate: rate,
      value: rate,
    };
  },
});
