import { registerMetric } from "../core/metric-registry";
import { getBuildUps } from "./_buildup-helpers";

registerMetric({
  id: "build_up_to_penalty_area",
  label: "Build-Ups To Penalty Area",
  category: "possession",
  tags: ["build_up", "entries", "chance_creation"],
  description: "Build-up possessions that reached the opponent penalty area.",
  compute: (ctx) => ({
    metricId: "build_up_to_penalty_area",
    label: "Build-Ups To Penalty Area",
    category: "possession",
    total: getBuildUps(ctx).filter((p) => p.reachedPenaltyArea).length,
  }),
});
