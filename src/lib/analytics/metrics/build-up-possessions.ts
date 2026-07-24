import { registerMetric } from "../core/metric-registry";
import { getBuildUps } from "./_buildup-helpers";

registerMetric({
  id: "build_up_possessions",
  label: "Build-Up Possessions",
  category: "possession",
  tags: ["build_up"],
  description: "Possessions that started in our defensive third.",
  compute: (ctx) => ({
    metricId: "build_up_possessions",
    label: "Build-Up Possessions",
    category: "possession",
    total: getBuildUps(ctx).length,
  }),
});
