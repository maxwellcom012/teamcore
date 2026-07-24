import { registerMetric } from "../core/metric-registry";
import { getBuildUps } from "./_buildup-helpers";
import { ratio } from "./_stats-helpers";
import { SHORT_BUILDUP_MAX_PASSES } from "./_style-helpers";

registerMetric({
  id: "short_build_up_pct",
  label: "Short Build-up %",
  category: "possession",
  tags: ["style", "build_up"],
  description: `Share of build-ups with ≤ ${SHORT_BUILDUP_MAX_PASSES} passes (0..1).`,
  compute: (ctx) => {
    const bups = getBuildUps(ctx);
    const n = bups.filter((p) => p.passCount <= SHORT_BUILDUP_MAX_PASSES).length;
    return {
      metricId: "short_build_up_pct",
      label: "Short Build-up %",
      category: "possession",
      total: bups.length,
      value: ratio(n, bups.length),
    };
  },
});
