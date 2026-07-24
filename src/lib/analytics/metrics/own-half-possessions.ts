import { registerMetric } from "../core/metric-registry";
import { buildPossessionAggregates, startedInOwnHalf } from "./_possession-helpers";

registerMetric({
  id: "own_half_possessions",
  label: "Own Half Possessions",
  category: "possession",
  description: "Possessions that began in our own half.",
  compute: (ctx) => ({
    metricId: "own_half_possessions",
    label: "Own Half Possessions",
    category: "possession",
    total: buildPossessionAggregates(ctx).filter(startedInOwnHalf).length,
  }),
});
