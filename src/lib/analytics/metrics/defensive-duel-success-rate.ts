import { registerMetric } from "../core/metric-registry";
import { countByOutcome, filterPairs } from "./_helpers";
import { isDefensiveDuel } from "./_defensive-helpers";

registerMetric({
  id: "defensive_duel_success_rate",
  label: "Defensive Duel Success %",
  category: "defensive",
  tags: ["duels", "efficiency"],
  description: "Fraction of defensive duels won (0..1).",
  compute: (ctx) => {
    const pairs = filterPairs(ctx, isDefensiveDuel);
    const { total, successful, unsuccessful } = countByOutcome(pairs);
    const decided = successful + unsuccessful;
    const rate = decided > 0 ? successful / decided : undefined;
    return {
      metricId: "defensive_duel_success_rate",
      label: "Defensive Duel Success %",
      category: "defensive",
      total,
      successful,
      unsuccessful,
      successRate: rate,
      value: rate,
    };
  },
});
