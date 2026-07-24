import { registerMetric } from "../core/metric-registry";
import { getBuildUps, isFailedBuildUp } from "./_buildup-helpers";

registerMetric({
  id: "build_up_failures",
  label: "Build-Up Failures",
  category: "possession",
  tags: ["build_up", "turnover"],
  description: "Build-up possessions that did not reach the final third.",
  compute: (ctx) => ({
    metricId: "build_up_failures",
    label: "Build-Up Failures",
    category: "possession",
    total: getBuildUps(ctx).filter(isFailedBuildUp).length,
  }),
});
