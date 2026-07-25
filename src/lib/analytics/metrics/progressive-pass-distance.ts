import { registerMetric } from "../core/metric-registry";
import { filterPairs, isPassPair } from "./_helpers";

// Sum of signed distance-toward-opponent-goal for progressive passes.
// FootballContext.distanceGain is orientation-normalized so no direction math.
registerMetric({
  id: "progressive_pass_distance",
  label: "Progressive Pass Distance",
  category: "passing",
  tags: ["progression", "distance"],
  description:
    "Total distance (normalized units) gained by progressive passes toward the opponent goal.",
  compute: (ctx) => {
    const pairs = filterPairs(ctx, (p) => isPassPair(p) && p.context.isProgressive);
    let value = 0;
    for (const p of pairs) if (p.context.distanceGain != null) value += p.context.distanceGain;
    return {
      metricId: "progressive_pass_distance",
      label: "Progressive Pass Distance",
      category: "passing",
      total: pairs.length,
      value,
    };
  },
});
