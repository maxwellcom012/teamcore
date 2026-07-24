import { registerMetric } from "../core/metric-registry";
import { countByEndThird } from "./_territory-helpers";
import { ratio } from "./_stats-helpers";

registerMetric({
  id: "middle_third_possession_pct",
  label: "Middle Third Possession %",
  category: "possession",
  tags: ["territory"],
  description: "Share of events ending in the middle third (0..1).",
  compute: (ctx) => {
    const c = countByEndThird(ctx);
    return {
      metricId: "middle_third_possession_pct",
      label: "Middle Third Possession %",
      category: "possession",
      total: c.total,
      value: ratio(c.middle, c.total),
    };
  },
});
