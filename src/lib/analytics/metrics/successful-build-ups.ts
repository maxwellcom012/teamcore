import { registerMetric } from "../core/metric-registry";
import { getBuildUps, isSuccessfulBuildUp } from "./_buildup-helpers";

registerMetric({
  id: "successful_build_ups",
  label: "Successful Build-Ups",
  category: "possession",
  tags: ["build_up", "progression"],
  description: "Build-up possessions that reached the final third.",
  compute: (ctx) => ({
    metricId: "successful_build_ups",
    label: "Successful Build-Ups",
    category: "possession",
    total: getBuildUps(ctx).filter(isSuccessfulBuildUp).length,
  }),
});
