import { registerMetric } from "../core/metric-registry";
import { mean } from "./_helpers";
import { buildPossessionAggregates } from "./_possession-helpers";

registerMetric({
  id: "average_possession_duration",
  label: "Average Possession Duration",
  category: "possession",
  tags: ["tempo"],
  description: "Mean possession duration in seconds. Ignores possessions with missing clock data.",
  compute: (ctx) => {
    const aggs = buildPossessionAggregates(ctx);
    const durs: number[] = [];
    for (const a of aggs) if (a.durationSeconds != null) durs.push(a.durationSeconds);
    return {
      metricId: "average_possession_duration",
      label: "Average Possession Duration",
      category: "possession",
      total: durs.length,
      value: mean(durs),
    };
  },
});
