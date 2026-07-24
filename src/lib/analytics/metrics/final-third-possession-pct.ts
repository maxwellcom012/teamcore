import { registerMetric } from "../core/metric-registry";
import { countByEndThird } from "./_territory-helpers";
import { ratio } from "./_stats-helpers";

registerMetric({
  id: "final_third_possession_pct",
  label: "Final Third Possession %",
  category: "possession",
  tags: ["territory"],
  description: "Share of events ending in the attacking (final) third (0..1).",
  compute: (ctx) => {
    const c = countByEndThird(ctx);
    return {
      metricId: "final_third_possession_pct",
      label: "Final Third Possession %",
      category: "possession",
      total: c.total,
      value: ratio(c.attacking, c.total),
    };
  },
});
