import { registerMetric } from "../core/metric-registry";
import { filterPairs, isPassPair, mean, passLength } from "./_helpers";

registerMetric({
  id: "average_backward_pass_distance",
  label: "Average Backward Pass Distance",
  category: "passing",
  tags: ["distance", "direction"],
  description: "Mean length of backward passes (playDirection = backward).",
  compute: (ctx) => {
    const pairs = filterPairs(ctx, (p) => isPassPair(p) && p.context.playDirection === "backward");
    const lengths: number[] = [];
    for (const p of pairs) {
      const l = passLength(p);
      if (l != null) lengths.push(l);
    }
    return {
      metricId: "average_backward_pass_distance",
      label: "Average Backward Pass Distance",
      category: "passing",
      total: lengths.length,
      value: mean(lengths),
    };
  },
});
