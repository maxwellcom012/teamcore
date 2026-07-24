import { registerMetric } from "../core/metric-registry";
import { ratio, sumBy } from "./_stats-helpers";

// Vertical Ratio = (forward + backward) / (forward + backward + lateral).
// Measures how much the ball moves vertically vs. laterally.
registerMetric({
  id: "vertical_ratio",
  label: "Vertical Ratio",
  category: "possession",
  tags: ["intelligence"],
  description: "Share of directional events moving vertically vs. laterally (0..1).",
  compute: (ctx) => {
    const fwd = sumBy(ctx.possessions, (p) => p.forwardEvents);
    const back = sumBy(ctx.possessions, (p) => p.backwardEvents);
    const lat = sumBy(ctx.possessions, (p) => p.lateralEvents);
    const total = fwd + back + lat;
    return {
      metricId: "vertical_ratio",
      label: "Vertical Ratio",
      category: "possession",
      total,
      value: ratio(fwd + back, total),
    };
  },
});
