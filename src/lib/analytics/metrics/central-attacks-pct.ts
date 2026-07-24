import { registerMetric } from "../core/metric-registry";
import { endInFinalThird } from "./_territory-helpers";
import { isCentral, pairEnd } from "./_lanes-helpers";
import { ratio } from "./_stats-helpers";

registerMetric({
  id: "central_attacks_pct",
  label: "Central Attacks %",
  category: "attacking",
  tags: ["style"],
  description: "Share of final-third events ending in the central lane (0..1).",
  compute: (ctx) => {
    const ft = ctx.pairs.filter(endInFinalThird);
    const central = ft.filter((p) => isCentral(pairEnd(p))).length;
    return {
      metricId: "central_attacks_pct",
      label: "Central Attacks %",
      category: "attacking",
      total: ft.length,
      value: ratio(central, ft.length),
      meta: { heuristic: true },
    };
  },
});
