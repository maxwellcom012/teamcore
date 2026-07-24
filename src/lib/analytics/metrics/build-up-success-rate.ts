import { registerMetric } from "../core/metric-registry";
import { getBuildUps, isSuccessfulBuildUp } from "./_buildup-helpers";

registerMetric({
  id: "build_up_success_rate",
  label: "Build-Up Success Rate",
  category: "possession",
  tags: ["build_up", "efficiency"],
  description: "Fraction of build-up possessions that reached the final third (0..1).",
  compute: (ctx) => {
    const buildups = getBuildUps(ctx);
    const successful = buildups.filter(isSuccessfulBuildUp).length;
    const rate = buildups.length > 0 ? successful / buildups.length : undefined;
    return {
      metricId: "build_up_success_rate",
      label: "Build-Up Success Rate",
      category: "possession",
      total: buildups.length,
      successful,
      unsuccessful: buildups.length - successful,
      successRate: rate,
      value: rate,
    };
  },
});
