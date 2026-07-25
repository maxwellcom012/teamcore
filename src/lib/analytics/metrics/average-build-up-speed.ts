import { registerMetric } from "../core/metric-registry";
import { buildPossessionAggregates } from "./_possession-helpers";
import { isBuildUpPossession } from "./_buildup-helpers";
import { ratio, sumBy } from "./_stats-helpers";

// Build-up speed = vertical gain per second across build-up possessions.
registerMetric({
  id: "average_build_up_speed",
  label: "Average Build-Up Speed",
  category: "possession",
  tags: ["build_up", "tempo"],
  description: "Vertical gain per second across build-up possessions.",
  compute: (ctx) => {
    const buildUps = buildPossessionAggregates(ctx).filter((a) =>
      isBuildUpPossession(a.possession),
    );
    const gain = sumBy(buildUps, (a) =>
      a.possession.totalDistanceGain > 0 ? a.possession.totalDistanceGain : 0,
    );
    const secs = sumBy(buildUps, (a) => a.durationSeconds);
    return {
      metricId: "average_build_up_speed",
      label: "Average Build-Up Speed",
      category: "possession",
      total: buildUps.length,
      value: ratio(gain, secs),
      meta: { heuristic: true },
    };
  },
});
