import { registerMetric } from "../core/metric-registry";
import { getBuildUps } from "./_buildup-helpers";
import { ratio } from "./_stats-helpers";
import { MIXED_BUILDUP_MAX_PASSES, MIXED_BUILDUP_MIN_PASSES } from "./_style-helpers";

registerMetric({
  id: "mixed_build_up_pct",
  label: "Mixed Build-up %",
  category: "possession",
  tags: ["style", "build_up"],
  description: `Share of build-ups with ${MIXED_BUILDUP_MIN_PASSES}–${MIXED_BUILDUP_MAX_PASSES} passes (0..1).`,
  compute: (ctx) => {
    const bups = getBuildUps(ctx);
    const n = bups.filter(
      (p) => p.passCount >= MIXED_BUILDUP_MIN_PASSES && p.passCount <= MIXED_BUILDUP_MAX_PASSES,
    ).length;
    return {
      metricId: "mixed_build_up_pct",
      label: "Mixed Build-up %",
      category: "possession",
      total: bups.length,
      value: ratio(n, bups.length),
      meta: { minPasses: MIXED_BUILDUP_MIN_PASSES, maxPasses: MIXED_BUILDUP_MAX_PASSES },
    };
  },
});
