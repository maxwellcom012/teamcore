import { registerMetric } from "../core/metric-registry";
import { filterPairs, isPassPair } from "./_helpers";
import { ratio } from "./_stats-helpers";

registerMetric({
  id: "progressive_pass_ratio",
  label: "Progressive Pass Ratio",
  category: "passing",
  tags: ["style", "progression"],
  description: "Share of passes classified as progressive (0..1).",
  compute: (ctx) => {
    const passes = filterPairs(ctx, isPassPair);
    const prog = passes.filter((p) => p.context.isProgressive).length;
    return {
      metricId: "progressive_pass_ratio",
      label: "Progressive Pass Ratio",
      category: "passing",
      total: passes.length,
      value: ratio(prog, passes.length),
    };
  },
});
