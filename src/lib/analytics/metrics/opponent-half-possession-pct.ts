import { registerMetric } from "../core/metric-registry";
import { endInOpponentHalf } from "./_territory-helpers";
import { ratio } from "./_stats-helpers";

registerMetric({
  id: "opponent_half_possession_pct",
  label: "Opponent Half Possession %",
  category: "possession",
  tags: ["territory"],
  description: "Share of events ending in the opponent half (0..1).",
  compute: (ctx) => {
    let n = 0,
      total = 0;
    for (const p of ctx.pairs) {
      if (!p.context.end) continue;
      total++;
      if (endInOpponentHalf(p)) n++;
    }
    return {
      metricId: "opponent_half_possession_pct",
      label: "Opponent Half Possession %",
      category: "possession",
      total,
      value: ratio(n, total),
    };
  },
});
