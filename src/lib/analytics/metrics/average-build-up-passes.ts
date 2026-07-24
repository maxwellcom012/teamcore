import { registerMetric } from "../core/metric-registry";
import { getBuildUps } from "./_buildup-helpers";
import { mean } from "./_helpers";

registerMetric({
  id: "average_build_up_passes",
  label: "Average Build-Up Passes",
  category: "possession",
  tags: ["build_up"],
  description: "Mean number of passes per build-up possession.",
  compute: (ctx) => {
    const buildups = getBuildUps(ctx);
    const counts = buildups.map((p) => p.passCount);
    return {
      metricId: "average_build_up_passes",
      label: "Average Build-Up Passes",
      category: "possession",
      total: buildups.length,
      value: mean(counts),
    };
  },
});
