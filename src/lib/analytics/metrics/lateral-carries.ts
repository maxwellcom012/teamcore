import { registerMetric } from "../core/metric-registry";
import { filterPairs, makeCountResult } from "./_helpers";
import { isCarryPair } from "./_progression-helpers";

registerMetric({
  id: "lateral_carries",
  label: "Lateral Carries",
  category: "carrying",
  tags: ["direction"],
  compute: (ctx) =>
    makeCountResult(
      "lateral_carries",
      "Lateral Carries",
      "carrying",
      filterPairs(ctx, (p) => isCarryPair(p) && p.context.playDirection === "lateral"),
    ),
});
