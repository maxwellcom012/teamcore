import { registerMetric } from "../core/metric-registry";
import { countByOutcome, filterPairs } from "./_helpers";
import { isTackle } from "./_defensive-helpers";

registerMetric({
  id: "tackle_success_rate",
  label: "Tackle Success %",
  category: "defensive",
  tags: ["duels", "efficiency"],
  description: "Fraction of tackles with a successful outcome (0..1).",
  compute: (ctx) => {
    const pairs = filterPairs(ctx, isTackle);
    const { total, successful, unsuccessful } = countByOutcome(pairs);
    const decided = successful + unsuccessful;
    const rate = decided > 0 ? successful / decided : undefined;
    return {
      metricId: "tackle_success_rate",
      label: "Tackle Success %",
      category: "defensive",
      total,
      successful,
      unsuccessful,
      successRate: rate,
      value: rate,
    };
  },
});
