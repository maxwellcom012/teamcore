import { registerMetric } from "../core/metric-registry";
import { filterPairs, isPassType, isSuccess, makeCountResult } from "./_helpers";

registerMetric({
  id: "successful_passes",
  label: "Successful Passes",
  category: "passing",
  compute: (ctx) =>
    makeCountResult(
      "successful_passes",
      "Successful Passes",
      "passing",
      filterPairs(ctx, (p) => isPassType(p.event.event_type) && isSuccess(p.event.outcome)),
    ),
});
