import { registerMetric } from "../core/metric-registry";
import { getBuildUps } from "./_buildup-helpers";

registerMetric({
  id: "build_up_to_final_third",
  label: "Build-Ups To Final Third",
  category: "possession",
  tags: ["build_up", "entries"],
  description: "Build-up possessions that reached the final third.",
  compute: (ctx) => ({
    metricId: "build_up_to_final_third",
    label: "Build-Ups To Final Third",
    category: "possession",
    total: getBuildUps(ctx).filter((p) => p.reachedFinalThird).length,
  }),
});
