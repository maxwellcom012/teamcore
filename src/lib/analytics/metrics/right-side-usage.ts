import { registerMetric } from "../core/metric-registry";
import { isRightHalf, pairStart } from "./_lanes-helpers";
import { ratio } from "./_stats-helpers";

registerMetric({
  id: "right_side_usage",
  label: "Right Side Usage",
  category: "attacking",
  tags: ["style"],
  description: "Share of events starting on the right half of the pitch (0..1).",
  compute: (ctx) => {
    let n = 0,
      total = 0;
    for (const p of ctx.pairs) {
      const s = pairStart(p);
      if (!s) continue;
      total++;
      if (isRightHalf(s)) n++;
    }
    return {
      metricId: "right_side_usage",
      label: "Right Side Usage",
      category: "attacking",
      total,
      value: ratio(n, total),
    };
  },
});
