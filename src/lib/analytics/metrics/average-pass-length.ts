import { registerMetric } from "../core/metric-registry";
import { filterPairs, isPassPair, mean, passLength } from "./_helpers";

registerMetric({
  id: "average_pass_length",
  label: "Average Pass Length",
  category: "passing",
  tags: ["distance"],
  description: "Mean euclidean length of all passes (normalized 0..100 pitch units).",
  compute: (ctx) => {
    const pairs = filterPairs(ctx, isPassPair);
    const lengths: number[] = [];
    for (const p of pairs) {
      const l = passLength(p);
      if (l != null) lengths.push(l);
    }
    return {
      metricId: "average_pass_length",
      label: "Average Pass Length",
      category: "passing",
      total: lengths.length,
      value: mean(lengths),
    };
  },
});
