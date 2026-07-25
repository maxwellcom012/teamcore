import { registerMetric } from "../core/metric-registry";
import { filterPairs, isPassType, makeCountResult } from "./_helpers";

registerMetric({
  id: "backward_passes",
  label: "Backward Passes",
  category: "passing",
  compute: (ctx) =>
    makeCountResult(
      "backward_passes",
      "Backward Passes",
      "passing",
      filterPairs(
        ctx,
        (p) => isPassType(p.event.event_type) && p.context.playDirection === "backward",
      ),
    ),
});
