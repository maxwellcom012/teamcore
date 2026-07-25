import { registerMetric } from "../core/metric-registry";
import { filterPairs, makeCountResult } from "./_helpers";
import { isInterception } from "./_defensive-helpers";

registerMetric({
  id: "interceptions",
  label: "Interceptions",
  category: "defensive",
  compute: (ctx) =>
    makeCountResult(
      "interceptions",
      "Interceptions",
      "defensive",
      filterPairs(ctx, isInterception),
    ),
});
