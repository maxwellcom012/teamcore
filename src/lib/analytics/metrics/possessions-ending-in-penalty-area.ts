import { registerMetric } from "../core/metric-registry";
import { buildPossessionAggregates } from "./_possession-helpers";

registerMetric({
  id: "possessions_ending_in_penalty_area",
  label: "Possessions Ending In Penalty Area",
  category: "possession",
  tags: ["territory"],
  description: "Possessions whose final event ends inside the opponent's penalty area.",
  compute: (ctx) => {
    const aggs = buildPossessionAggregates(ctx);
    let n = 0;
    for (const a of aggs) {
      const last = a.pairs[a.pairs.length - 1];
      if (last?.context.inOpponentBoxEnd) n++;
    }
    return {
      metricId: "possessions_ending_in_penalty_area",
      label: "Possessions Ending In Penalty Area",
      category: "possession",
      total: n,
    };
  },
});
