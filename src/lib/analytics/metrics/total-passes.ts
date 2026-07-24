import { registerMetric } from "../core/metric-registry";
import { filterPairs, isPassPair, makeCountResult } from "./_helpers";

registerMetric({
  id: "total_passes",
  label: "Total Passes",
  category: "passing",
  tags: ["volume"],
  description: "All attempted passes of any type (open play, cross, through ball, long ball, key pass).",
  compute: (ctx) => makeCountResult(
    "total_passes",
    "Total Passes",
    "passing",
    filterPairs(ctx, isPassPair),
  ),
});
