import { registerMetric } from "../core/metric-registry";
import { ratio } from "./_stats-helpers";

registerMetric({
  id: "crossing_frequency",
  label: "Crossing Frequency",
  category: "attacking",
  tags: ["style"],
  description: "Crosses per possession.",
  compute: (ctx) => {
    const crosses = ctx.pairs.filter((p) => p.event.event_type === "cross").length;
    return {
      metricId: "crossing_frequency",
      label: "Crossing Frequency",
      category: "attacking",
      total: crosses,
      value: ratio(crosses, ctx.possessions.length),
    };
  },
});
