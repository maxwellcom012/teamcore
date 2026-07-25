import { registerMetric } from "../core/metric-registry";

// Territory Gain = total positive vertical progression (sum of positive
// distanceGain toward the opponent goal) across every event. Backward moves
// are ignored so it reflects territory won, not net displacement.
registerMetric({
  id: "territory_gain",
  label: "Territory Gain",
  category: "possession",
  tags: ["territory", "progression"],
  description: "Sum of forward progression toward the opponent goal across all events.",
  compute: (ctx) => {
    let gain = 0,
      n = 0;
    for (const p of ctx.pairs) {
      const g = p.context.distanceGain;
      if (g != null && g > 0) {
        gain += g;
        n++;
      }
    }
    return {
      metricId: "territory_gain",
      label: "Territory Gain",
      category: "possession",
      total: n,
      value: gain,
    };
  },
});
