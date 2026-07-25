import { registerMetric } from "../core/metric-registry";
import { filterPairs, makeCountResult } from "./_helpers";
import { isCarryPair } from "./_progression-helpers";

registerMetric({
  id: "carries_into_final_third",
  label: "Carries Into Final Third",
  category: "carrying",
  tags: ["progression", "entries"],
  compute: (ctx) =>
    makeCountResult(
      "carries_into_final_third",
      "Carries Into Final Third",
      "carrying",
      filterPairs(ctx, (p) => isCarryPair(p) && p.context.enteredFinalThird),
    ),
});
