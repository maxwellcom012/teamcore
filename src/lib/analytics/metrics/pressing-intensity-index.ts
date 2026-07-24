import { registerMetric } from "../core/metric-registry";
import { pressingActionPairs } from "./_press-helpers";
import { ratio } from "./_stats-helpers";

// Intensity = pressing actions in the opponent half per possession.
registerMetric({
  id: "pressing_intensity_index",
  label: "Pressing Intensity Index",
  category: "defensive",
  tags: ["style", "pressing"],
  description: "Pressing actions in the opponent half per possession.",
  compute: (ctx) => {
    const press = pressingActionPairs(ctx);
    const inOppHalf = press.filter((p) => p.context.startHalf === "opponent").length;
    return {
      metricId: "pressing_intensity_index",
      label: "Pressing Intensity Index",
      category: "defensive",
      total: inOppHalf,
      value: ratio(inOppHalf, ctx.possessions.length),
      meta: { heuristic: true },
    };
  },
});
