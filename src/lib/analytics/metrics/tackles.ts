import { registerMetric } from "../core/metric-registry";
import { filterPairs, makeCountResult } from "./_helpers";
import { isTackle } from "./_defensive-helpers";

registerMetric({
  id: "tackles",
  label: "Tackles",
  category: "defensive",
  tags: ["duels"],
  compute: (ctx) => makeCountResult("tackles", "Tackles", "defensive", filterPairs(ctx, isTackle)),
});
