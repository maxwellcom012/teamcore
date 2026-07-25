import { registerMetric } from "../core/metric-registry";
import { endInFinalThird } from "./_territory-helpers";
import { ratio } from "./_stats-helpers";

// Field tilt = share of our team's touches that occur in the opponent's final
// third. True field tilt is computed against opponent touches; with single-
// team data we approximate — hence heuristic.
registerMetric({
  id: "field_tilt",
  label: "Field Tilt",
  category: "possession",
  tags: ["territory"],
  description: "Share of our touches occurring in the opponent's final third (0..1).",
  compute: (ctx) => {
    let inFT = 0,
      total = 0;
    for (const p of ctx.pairs) {
      if (!p.context.end) continue;
      total++;
      if (endInFinalThird(p)) inFT++;
    }
    return {
      metricId: "field_tilt",
      label: "Field Tilt",
      category: "possession",
      total,
      value: ratio(inFT, total),
      meta: { heuristic: true },
    };
  },
});
