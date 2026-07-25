import { registerMetric } from "../core/metric-registry";
import { isLeftHalf, pairStart } from "./_lanes-helpers";
import { ratio } from "./_stats-helpers";

registerMetric({
  id: "left_side_usage",
  label: "Left Side Usage",
  category: "attacking",
  tags: ["style"],
  description: "Share of events starting on the left half of the pitch (0..1).",
  compute: (ctx) => {
    let n = 0,
      total = 0;
    for (const p of ctx.pairs) {
      const s = pairStart(p);
      if (!s) continue;
      total++;
      if (isLeftHalf(s)) n++;
    }
    return {
      metricId: "left_side_usage",
      label: "Left Side Usage",
      category: "attacking",
      total,
      value: ratio(n, total),
    };
  },
});
