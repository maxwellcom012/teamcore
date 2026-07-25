import { registerMetric } from "../core/metric-registry";
import { ratio } from "./_stats-helpers";

registerMetric({
  id: "forward_progression_pct",
  label: "Forward Progression %",
  category: "possession",
  tags: ["progression"],
  description: "Share of directional events classified as forward (0..1).",
  compute: (ctx) => {
    let fwd = 0,
      total = 0;
    for (const p of ctx.pairs) {
      if (p.context.playDirection == null) continue;
      total++;
      if (p.context.playDirection === "forward") fwd++;
    }
    return {
      metricId: "forward_progression_pct",
      label: "Forward Progression %",
      category: "possession",
      total,
      value: ratio(fwd, total),
    };
  },
});
