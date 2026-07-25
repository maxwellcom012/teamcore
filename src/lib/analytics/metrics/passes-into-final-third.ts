import { registerMetric } from "../core/metric-registry";
import { filterPairs, isPassPair, makeCountResult } from "./_helpers";

registerMetric({
  id: "passes_into_final_third",
  label: "Passes Into Final Third",
  category: "passing",
  tags: ["progression", "entries"],
  description: "Passes whose start is outside the attacking third and end is inside it.",
  compute: (ctx) =>
    makeCountResult(
      "passes_into_final_third",
      "Passes Into Final Third",
      "passing",
      filterPairs(ctx, (p) => isPassPair(p) && p.context.enteredFinalThird),
    ),
});
