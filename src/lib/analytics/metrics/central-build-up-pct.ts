import { registerMetric } from "../core/metric-registry";
import { buildPossessionAggregates } from "./_possession-helpers";
import { isBuildUpPossession } from "./_buildup-helpers";
import { isCentral } from "./_lanes-helpers";
import { ratio } from "./_stats-helpers";

// A build-up is "central" when its first event starts in the central lane.
registerMetric({
  id: "central_build_up_pct",
  label: "Central Build-up %",
  category: "possession",
  tags: ["style", "build_up"],
  description: "Share of build-ups whose first event starts in the central lane (0..1).",
  compute: (ctx) => {
    const bups = buildPossessionAggregates(ctx).filter((a) => isBuildUpPossession(a.possession));
    const n = bups.filter((a) => isCentral(a.pairs[0]?.context.start ?? null)).length;
    return {
      metricId: "central_build_up_pct",
      label: "Central Build-up %",
      category: "possession",
      total: bups.length,
      value: ratio(n, bups.length),
      meta: { heuristic: true },
    };
  },
});
