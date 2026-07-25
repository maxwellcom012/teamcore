import { registerMetric } from "../core/metric-registry";
import { buildPossessionAggregates } from "./_possession-helpers";
import { ratio, sumBy } from "./_stats-helpers";

// Ball Advancement Rate = total forward distance gained per minute of
// possession, aggregated over the match. Heuristic — depends on clock data.
registerMetric({
  id: "ball_advancement_rate",
  label: "Ball Advancement Rate",
  category: "possession",
  tags: ["progression", "tempo"],
  description: "Forward distance gained per minute of possession.",
  compute: (ctx) => {
    const aggs = buildPossessionAggregates(ctx);
    const totalGain = sumBy(ctx.possessions, (p) =>
      p.totalDistanceGain > 0 ? p.totalDistanceGain : 0,
    );
    const totalSeconds = sumBy(aggs, (a) => a.durationSeconds);
    const perMinute = ratio(totalGain, totalSeconds / 60);
    return {
      metricId: "ball_advancement_rate",
      label: "Ball Advancement Rate",
      category: "possession",
      total: aggs.length,
      value: perMinute,
      meta: { heuristic: true },
    };
  },
});
