import { registerMetric } from "../core/metric-registry";
import { buildPossessionAggregates } from "./_possession-helpers";
import { ratio } from "./_stats-helpers";
import { SHORT_POSSESSION_MAX_SECONDS } from "./_style-helpers";

registerMetric({
  id: "short_possession_pct",
  label: "Short Possession %",
  category: "possession",
  tags: ["style", "tempo"],
  description: `Share of possessions lasting ≤ ${SHORT_POSSESSION_MAX_SECONDS}s (0..1).`,
  compute: (ctx) => {
    const aggs = buildPossessionAggregates(ctx);
    let n = 0,
      denom = 0;
    for (const a of aggs) {
      if (a.durationSeconds == null) continue;
      denom++;
      if (a.durationSeconds <= SHORT_POSSESSION_MAX_SECONDS) n++;
    }
    return {
      metricId: "short_possession_pct",
      label: "Short Possession %",
      category: "possession",
      total: denom,
      value: ratio(n, denom),
      meta: { threshold: SHORT_POSSESSION_MAX_SECONDS },
    };
  },
});
