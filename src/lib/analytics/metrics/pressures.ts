import { registerMetric } from "../core/metric-registry";
import { filterPairs, makeCountResult } from "./_helpers";
import { isPressure } from "./_defensive-helpers";

registerMetric({
  id: "pressures",
  label: "Pressures",
  category: "defensive",
  tags: ["pressing", "heuristic"],
  description:
    "Contest-style pressure proxy: tackles + duels + aerial duels. Approximated because the schema has no explicit pressure verb.",
  compute: (ctx) => {
    const result = makeCountResult(
      "pressures",
      "Pressures",
      "defensive",
      filterPairs(ctx, isPressure),
    );
    result.meta = { heuristic: true };
    return result;
  },
});
