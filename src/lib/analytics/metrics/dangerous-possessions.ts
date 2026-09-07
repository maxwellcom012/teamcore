import { registerMetric } from "../core/metric-registry";
import { buildPossessionAggregates } from "./_possession-helpers";
import { endsWithShot } from "./_chance-helpers";

// Dangerous possession = reached the penalty area or ended in a shot.
registerMetric({
  id: "dangerous_possessions",
  label: "Dangerous Possessions",
  category: "attacking",
  tags: ["chance_creation"],
  description: "Possessions that reached the penalty area or ended in a shot.",
  compute: (ctx) => {
    const aggs = buildPossessionAggregates(ctx);
    let n = 0;
    for (const a of aggs) {
      if (a.possession.reachedPenaltyArea || endsWithShot(a, ctx)) n++;
    }
    return {
      metricId: "dangerous_possessions",
      label: "Dangerous Possessions",
      category: "attacking",
      total: n,
      meta: { heuristic: true },
    };
  },
});
