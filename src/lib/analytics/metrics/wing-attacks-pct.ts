import { registerMetric } from "../core/metric-registry";
import { endInFinalThird } from "./_territory-helpers";
import { isWide, pairEnd } from "./_lanes-helpers";
import { ratio } from "./_stats-helpers";

// Wing attacks = final-third events whose end position sits in a wide lane.
registerMetric({
  id: "wing_attacks_pct",
  label: "Wing Attacks %",
  category: "attacking",
  tags: ["style"],
  description: "Share of final-third events ending in a wide lane (0..1).",
  compute: (ctx) => {
    const ft = ctx.pairs.filter(endInFinalThird);
    const wide = ft.filter((p) => isWide(pairEnd(p))).length;
    return {
      metricId: "wing_attacks_pct",
      label: "Wing Attacks %",
      category: "attacking",
      total: ft.length,
      value: ratio(wide, ft.length),
      meta: { heuristic: true },
    };
  },
});
