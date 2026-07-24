import { registerMetric } from "../core/metric-registry";
import { getBuildUps } from "./_buildup-helpers";
import { mean } from "./_helpers";

// Average build-up "length" as event count per possession. Complementary to
// average_build_up_passes which counts only passes.
registerMetric({
  id: "average_build_up_length",
  label: "Average Build-Up Length",
  category: "possession",
  tags: ["build_up"],
  description: "Mean number of events per build-up possession.",
  compute: (ctx) => {
    const buildups = getBuildUps(ctx);
    const counts = buildups.map((p) => p.eventCount);
    return {
      metricId: "average_build_up_length",
      label: "Average Build-Up Length",
      category: "possession",
      total: buildups.length,
      value: mean(counts),
    };
  },
});
