import { registerMetric } from "../core/metric-registry";
import { ratio } from "./_stats-helpers";

registerMetric({
  id: "through_ball_frequency",
  label: "Through Ball Frequency",
  category: "attacking",
  tags: ["style"],
  description: "Through balls per possession.",
  compute: (ctx) => {
    const tbs = ctx.pairs.filter((p) => p.event.event_type === "through_ball").length;
    return {
      metricId: "through_ball_frequency",
      label: "Through Ball Frequency",
      category: "attacking",
      total: tbs,
      value: ratio(tbs, ctx.possessions.length),
    };
  },
});
