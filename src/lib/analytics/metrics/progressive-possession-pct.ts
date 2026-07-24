import { registerMetric } from "../core/metric-registry";
import { ratio } from "./_stats-helpers";

registerMetric({
  id: "progressive_possession_pct",
  label: "Progressive Possession %",
  category: "possession",
  tags: ["progression"],
  description: "Share of possessions containing at least one progressive event (0..1).",
  compute: (ctx) => {
    let n = 0;
    for (const p of ctx.possessions) if (p.progressiveEvents > 0) n++;
    return {
      metricId: "progressive_possession_pct",
      label: "Progressive Possession %",
      category: "possession",
      total: ctx.possessions.length,
      value: ratio(n, ctx.possessions.length),
    };
  },
});
