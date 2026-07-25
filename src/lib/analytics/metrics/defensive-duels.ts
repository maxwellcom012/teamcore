import { registerMetric } from "../core/metric-registry";
import { filterPairs, makeCountResult } from "./_helpers";
import { isDefensiveDuel } from "./_defensive-helpers";

registerMetric({
  id: "defensive_duels",
  label: "Defensive Duels",
  category: "defensive",
  tags: ["duels"],
  description: "Ground and aerial duels contested defensively.",
  compute: (ctx) =>
    makeCountResult(
      "defensive_duels",
      "Defensive Duels",
      "defensive",
      filterPairs(ctx, isDefensiveDuel),
    ),
});
