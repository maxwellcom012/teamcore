import { registerMetric } from "../core/metric-registry";
import { filterPairs, isPassType, makeCountResult } from "./_helpers";

registerMetric({
  id: "forward_passes",
  label: "Forward Passes",
  category: "passing",
  compute: (ctx) =>
    makeCountResult(
      "forward_passes",
      "Forward Passes",
      "passing",
      filterPairs(
        ctx,
        (p) => isPassType(p.event.event_type) && p.context.playDirection === "forward",
      ),
    ),
});
