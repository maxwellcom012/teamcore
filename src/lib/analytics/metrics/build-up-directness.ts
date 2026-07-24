import { registerMetric } from "../core/metric-registry";
import { getBuildUps } from "./_buildup-helpers";
import { meanBy } from "./_stats-helpers";

// Directness of build-up = mean forward gain per event within build-ups.
registerMetric({
  id: "build_up_directness",
  label: "Build-Up Directness",
  category: "possession",
  tags: ["build_up", "progression"],
  description: "Mean forward gain per event across build-up possessions.",
  compute: (ctx) => {
    const bups = getBuildUps(ctx);
    return {
      metricId: "build_up_directness",
      label: "Build-Up Directness",
      category: "possession",
      total: bups.length,
      value: meanBy(bups, (p) => (p.eventCount > 0 ? p.totalDistanceGain / p.eventCount : null)),
      meta: { heuristic: true },
    };
  },
});
