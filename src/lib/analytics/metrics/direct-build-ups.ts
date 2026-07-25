import { registerMetric } from "../core/metric-registry";
import { DIRECT_BUILDUP_MAX_PASSES, getBuildUps, isSuccessfulBuildUp } from "./_buildup-helpers";

registerMetric({
  id: "direct_build_ups",
  label: "Direct Build-Ups",
  category: "possession",
  tags: ["build_up", "tempo"],
  description: "Successful build-ups that reached the final third in few passes (≤ 4).",
  compute: (ctx) => ({
    metricId: "direct_build_ups",
    label: "Direct Build-Ups",
    category: "possession",
    total: getBuildUps(ctx).filter(
      (p) => isSuccessfulBuildUp(p) && p.passCount <= DIRECT_BUILDUP_MAX_PASSES,
    ).length,
    meta: { passThreshold: DIRECT_BUILDUP_MAX_PASSES },
  }),
});
