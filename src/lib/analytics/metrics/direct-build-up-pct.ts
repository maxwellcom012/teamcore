import { registerMetric } from "../core/metric-registry";
import { DIRECT_BUILDUP_MAX_PASSES, getBuildUps, isSuccessfulBuildUp } from "./_buildup-helpers";
import { ratio } from "./_stats-helpers";

registerMetric({
  id: "direct_build_up_pct",
  label: "Direct Build-up %",
  category: "possession",
  tags: ["style", "build_up"],
  description: "Share of build-ups reaching final third in few passes (0..1).",
  compute: (ctx) => {
    const bups = getBuildUps(ctx);
    const n = bups.filter(
      (p) => isSuccessfulBuildUp(p) && p.passCount <= DIRECT_BUILDUP_MAX_PASSES,
    ).length;
    return {
      metricId: "direct_build_up_pct",
      label: "Direct Build-up %",
      category: "possession",
      total: bups.length,
      value: ratio(n, bups.length),
      meta: { passThreshold: DIRECT_BUILDUP_MAX_PASSES },
    };
  },
});
