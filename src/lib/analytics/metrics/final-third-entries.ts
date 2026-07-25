import { registerMetric } from "../core/metric-registry";
import { filterPairs, makeCountResult } from "./_helpers";

registerMetric({
  id: "final_third_entries",
  label: "Final Third Entries",
  category: "attacking",
  tags: ["progression"],
  compute: (ctx) =>
    makeCountResult(
      "final_third_entries",
      "Final Third Entries",
      "attacking",
      filterPairs(ctx, (p) => p.context.enteredFinalThird),
    ),
});
