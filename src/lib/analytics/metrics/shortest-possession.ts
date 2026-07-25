import { registerMetric } from "../core/metric-registry";
import { buildPossessionAggregates } from "./_possession-helpers";

registerMetric({
  id: "shortest_possession",
  label: "Shortest Possession",
  category: "possession",
  description: "Shortest possession by duration in seconds.",
  compute: (ctx) => {
    let best: number | undefined;
    for (const a of buildPossessionAggregates(ctx)) {
      if (a.durationSeconds != null && (best === undefined || a.durationSeconds < best))
        best = a.durationSeconds;
    }
    return {
      metricId: "shortest_possession",
      label: "Shortest Possession",
      category: "possession",
      total: ctx.possessions.length,
      value: best,
    };
  },
});
