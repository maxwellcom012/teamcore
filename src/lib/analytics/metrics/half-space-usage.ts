import { registerMetric } from "../core/metric-registry";
import { isHalfSpace, pairStart } from "./_lanes-helpers";
import { ratio } from "./_stats-helpers";

registerMetric({
  id: "half_space_usage",
  label: "Half-space Usage",
  category: "attacking",
  tags: ["style"],
  description: "Share of events starting in the left or right half-space bands (0..1).",
  compute: (ctx) => {
    let n = 0,
      total = 0;
    for (const p of ctx.pairs) {
      const s = pairStart(p);
      if (!s) continue;
      total++;
      if (isHalfSpace(s)) n++;
    }
    return {
      metricId: "half_space_usage",
      label: "Half-space Usage",
      category: "attacking",
      total,
      value: ratio(n, total),
      meta: { heuristic: true },
    };
  },
});
