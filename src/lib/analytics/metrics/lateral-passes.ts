import { registerMetric } from "../core/metric-registry";
import { filterPairs, isPassType, makeCountResult } from "./_helpers";

registerMetric({
  id: "lateral_passes",
  label: "Lateral Passes",
  category: "passing",
  compute: (ctx) =>
    makeCountResult(
      "lateral_passes",
      "Lateral Passes",
      "passing",
      filterPairs(
        ctx,
        (p) => isPassType(p.event.event_type) && p.context.playDirection === "lateral",
      ),
    ),
});
