import { registerMetric } from "../core/metric-registry";
import { filterPairs, isPassPair, makeCountResult } from "./_helpers";

// A line-breaking pass crosses at least one third boundary in the attacking
// direction. FootballContext already exposes crossedThird (any third crossed).
registerMetric({
  id: "line_breaking_passes",
  label: "Line-Breaking Passes",
  category: "passing",
  tags: ["progression"],
  description: "Passes that cross at least one pitch third boundary.",
  compute: (ctx) =>
    makeCountResult(
      "line_breaking_passes",
      "Line-Breaking Passes",
      "passing",
      filterPairs(ctx, (p) => isPassPair(p) && p.context.crossedThird),
    ),
});
