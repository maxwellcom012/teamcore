import { registerMetric } from "../core/metric-registry";
import { countByEndThird } from "./_territory-helpers";
import { ratio } from "./_stats-helpers";

registerMetric({
  id: "defensive_third_possession_pct",
  label: "Defensive Third Possession %",
  category: "possession",
  tags: ["territory"],
  description: "Share of events ending in the defensive third (0..1).",
  compute: (ctx) => {
    const c = countByEndThird(ctx);
    return {
      metricId: "defensive_third_possession_pct",
      label: "Defensive Third Possession %",
      category: "possession",
      total: c.total,
      value: ratio(c.defensive, c.total),
    };
  },
});
