import { registerMetric } from "../core/metric-registry";
import { buildPossessionAggregates } from "./_possession-helpers";
import { isBuildUpPossession } from "./_buildup-helpers";
import { isWide } from "./_lanes-helpers";
import { ratio } from "./_stats-helpers";

registerMetric({
  id: "wide_build_up_pct",
  label: "Wide Build-up %",
  category: "possession",
  tags: ["style", "build_up"],
  description: "Share of build-ups whose first event starts in a wide lane (0..1).",
  compute: (ctx) => {
    const bups = buildPossessionAggregates(ctx).filter((a) => isBuildUpPossession(a.possession));
    const n = bups.filter((a) => isWide(a.pairs[0]?.context.start ?? null)).length;
    return {
      metricId: "wide_build_up_pct",
      label: "Wide Build-up %",
      category: "possession",
      total: bups.length,
      value: ratio(n, bups.length),
      meta: { heuristic: true },
    };
  },
});
