import { registerMetric } from "../core/metric-registry";
import { getBuildUps } from "./_buildup-helpers";
import { meanBy } from "./_stats-helpers";

registerMetric({
  id: "build_up_vertical_gain",
  label: "Build-Up Vertical Gain",
  category: "possession",
  tags: ["build_up", "progression"],
  description: "Mean total forward distance gained during build-up possessions.",
  compute: (ctx) => {
    const bups = getBuildUps(ctx);
    return {
      metricId: "build_up_vertical_gain",
      label: "Build-Up Vertical Gain",
      category: "possession",
      total: bups.length,
      value: meanBy(bups, (p) => p.totalDistanceGain),
    };
  },
});
