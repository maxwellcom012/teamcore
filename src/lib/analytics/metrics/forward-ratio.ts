import { registerMetric } from "../core/metric-registry";
import { ratio, sumBy } from "./_stats-helpers";

// Forward Ratio = forward / (forward + backward + lateral) across all events.
registerMetric({
  id: "forward_ratio",
  label: "Forward Ratio",
  category: "possession",
  tags: ["intelligence", "progression"],
  description: "Share of directional events classified as forward (0..1).",
  compute: (ctx) => {
    const fwd = sumBy(ctx.possessions, (p) => p.forwardEvents);
    const back = sumBy(ctx.possessions, (p) => p.backwardEvents);
    const lat = sumBy(ctx.possessions, (p) => p.lateralEvents);
    const total = fwd + back + lat;
    return {
      metricId: "forward_ratio",
      label: "Forward Ratio",
      category: "possession",
      total,
      value: ratio(fwd, total),
    };
  },
});
