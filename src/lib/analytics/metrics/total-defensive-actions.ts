import { registerMetric } from "../core/metric-registry";
import { filterPairs, makeCountResult } from "./_helpers";
import { isDefensiveAction } from "./_defensive-helpers";

registerMetric({
  id: "total_defensive_actions",
  label: "Total Defensive Actions",
  category: "defensive",
  tags: ["volume"],
  description:
    "All defensive actions: tackles, interceptions, clearances, blocks, duels, aerial duels, recoveries.",
  compute: (ctx) =>
    makeCountResult(
      "total_defensive_actions",
      "Total Defensive Actions",
      "defensive",
      filterPairs(ctx, isDefensiveAction),
    ),
});
