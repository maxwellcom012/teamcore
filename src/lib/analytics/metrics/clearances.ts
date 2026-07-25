import { registerMetric } from "../core/metric-registry";
import { filterPairs, makeCountResult } from "./_helpers";
import { isClearance } from "./_defensive-helpers";

registerMetric({
  id: "clearances",
  label: "Clearances",
  category: "defensive",
  compute: (ctx) =>
    makeCountResult("clearances", "Clearances", "defensive", filterPairs(ctx, isClearance)),
});
