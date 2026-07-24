import { registerMetric } from "../core/metric-registry";
import { buildPossessionAggregates, startedInOpponentHalf } from "./_possession-helpers";

registerMetric({
  id: "opponent_half_possessions",
  label: "Opponent Half Possessions",
  category: "possession",
  tags: ["pressing"],
  description: "Possessions that began in the opponent half — high starting positions.",
  compute: (ctx) => ({
    metricId: "opponent_half_possessions",
    label: "Opponent Half Possessions",
    category: "possession",
    total: buildPossessionAggregates(ctx).filter(startedInOpponentHalf).length,
  }),
});
