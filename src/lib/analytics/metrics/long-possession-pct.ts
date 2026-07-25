import { registerMetric } from "../core/metric-registry";
import { buildPossessionAggregates } from "./_possession-helpers";
import { ratio } from "./_stats-helpers";
import { LONG_POSSESSION_MIN_SECONDS } from "./_style-helpers";

registerMetric({
  id: "long_possession_pct",
  label: "Long Possession %",
  category: "possession",
  tags: ["style", "tempo"],
  description: `Share of possessions lasting ≥ ${LONG_POSSESSION_MIN_SECONDS}s (0..1).`,
  compute: (ctx) => {
    const aggs = buildPossessionAggregates(ctx);
    let n = 0,
      denom = 0;
    for (const a of aggs) {
      if (a.durationSeconds == null) continue;
      denom++;
      if (a.durationSeconds >= LONG_POSSESSION_MIN_SECONDS) n++;
    }
    return {
      metricId: "long_possession_pct",
      label: "Long Possession %",
      category: "possession",
      total: denom,
      value: ratio(n, denom),
      meta: { threshold: LONG_POSSESSION_MIN_SECONDS },
    };
  },
});
