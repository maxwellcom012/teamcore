import { registerMetric } from "../core/metric-registry";
import { buildPossessionAggregates } from "./_possession-helpers";
import { ratio, sumBy } from "./_stats-helpers";
import { eventTimeSeconds } from "./_helpers";

// Single-team data lacks opponent possessions, so possession % is
// approximated as our team's total possession time over the observed
// match window (first→last event across all our events).
registerMetric({
  id: "possession_pct",
  label: "Possession %",
  category: "possession",
  tags: ["style"],
  description: "Approximate share of match time in our possession (0..1).",
  compute: (ctx) => {
    const aggs = buildPossessionAggregates(ctx);
    const ours = sumBy(aggs, (a) => a.durationSeconds);
    let firstT: number | null = null,
      lastT: number | null = null;
    for (const p of ctx.pairs) {
      const t = eventTimeSeconds(p.event);
      if (t == null) continue;
      if (firstT == null || t < firstT) firstT = t;
      if (lastT == null || t > lastT) lastT = t;
    }
    const window = firstT != null && lastT != null ? Math.max(0, lastT - firstT) : 0;
    return {
      metricId: "possession_pct",
      label: "Possession %",
      category: "possession",
      total: aggs.length,
      value: ratio(ours, window),
      meta: { heuristic: true },
    };
  },
});
