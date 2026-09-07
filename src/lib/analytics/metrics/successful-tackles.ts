import { registerMetric } from "../core/metric-registry";
import { filterPairs, isSuccessPair, makeCountResult } from "./_helpers";
import { isTackle } from "./_defensive-helpers";

registerMetric({
  id: "successful_tackles",
  label: "Successful Tackles",
  category: "defensive",
  tags: ["duels", "efficiency"],
  compute: (ctx) =>
    makeCountResult(
      "successful_tackles",
      "Successful Tackles",
      "defensive",
      filterPairs(ctx, (p) => isTackle(p) && isSuccessPair(p)),
    ),
});
