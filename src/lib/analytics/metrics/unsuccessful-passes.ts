import { registerMetric } from "../core/metric-registry";
import { filterPairs, isFailure, isPassType, makeCountResult } from "./_helpers";

registerMetric({
  id: "unsuccessful_passes",
  label: "Unsuccessful Passes",
  category: "passing",
  compute: (ctx) =>
    makeCountResult(
      "unsuccessful_passes",
      "Unsuccessful Passes",
      "passing",
      filterPairs(ctx, (p) => isPassType(p.event.event_type) && isFailure(p.event.outcome)),
    ),
});
