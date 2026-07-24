import { registerMetric } from "../core/metric-registry";
import { filterPairs, makeCountResult } from "./_helpers";
import { isBlock } from "./_defensive-helpers";

registerMetric({
  id: "blocks",
  label: "Blocks",
  category: "defensive",
  compute: (ctx) => makeCountResult("blocks", "Blocks", "defensive", filterPairs(ctx, isBlock)),
});
