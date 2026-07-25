import { registerMetric } from "../core/metric-registry";
import { filterPairs, makeCountResult } from "./_helpers";
import { isCarryPair } from "./_progression-helpers";

registerMetric({
  id: "forward_carries",
  label: "Forward Carries",
  category: "carrying",
  tags: ["direction"],
  compute: (ctx) =>
    makeCountResult(
      "forward_carries",
      "Forward Carries",
      "carrying",
      filterPairs(ctx, (p) => isCarryPair(p) && p.context.playDirection === "forward"),
    ),
});
