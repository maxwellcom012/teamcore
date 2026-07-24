import { registerMetric } from "../core/metric-registry";
import { getBuildUps } from "./_buildup-helpers";
import { ratio } from "./_stats-helpers";

// Build-up efficiency = share of build-ups reaching the penalty area (a
// stricter success criterion than final-third success rate).
registerMetric({
  id: "build_up_efficiency",
  label: "Build-Up Efficiency",
  category: "possession",
  tags: ["build_up"],
  description: "Share of build-up possessions that reached the penalty area (0..1).",
  compute: (ctx) => {
    const bups = getBuildUps(ctx);
    const success = bups.filter((p) => p.reachedPenaltyArea).length;
    return {
      metricId: "build_up_efficiency",
      label: "Build-Up Efficiency",
      category: "possession",
      total: bups.length,
      value: ratio(success, bups.length),
      meta: { heuristic: true },
    };
  },
});
