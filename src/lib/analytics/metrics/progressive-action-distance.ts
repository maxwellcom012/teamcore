import { registerMetric } from "../core/metric-registry";
import { filterPairs } from "./_helpers";
import { isProgressiveActionPair } from "./_progression-helpers";

registerMetric({
  id: "progressive_action_distance",
  label: "Progressive Action Distance",
  category: "attacking",
  tags: ["progression", "distance"],
  description:
    "Total normalized distance gained toward the opponent goal across all progressive actions.",
  compute: (ctx) => {
    const pairs = filterPairs(ctx, isProgressiveActionPair);
    let value = 0;
    for (const p of pairs) if (p.context.distanceGain != null) value += p.context.distanceGain;
    return {
      metricId: "progressive_action_distance",
      label: "Progressive Action Distance",
      category: "attacking",
      total: pairs.length,
      value,
    };
  },
});
