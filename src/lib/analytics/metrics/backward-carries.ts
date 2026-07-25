import { registerMetric } from "../core/metric-registry";
import { filterPairs, makeCountResult } from "./_helpers";
import { isCarryPair } from "./_progression-helpers";

registerMetric({
  id: "backward_carries",
  label: "Backward Carries",
  category: "carrying",
  tags: ["direction"],
  compute: (ctx) =>
    makeCountResult(
      "backward_carries",
      "Backward Carries",
      "carrying",
      filterPairs(ctx, (p) => isCarryPair(p) && p.context.playDirection === "backward"),
    ),
});
