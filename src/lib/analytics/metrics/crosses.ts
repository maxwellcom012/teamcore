import { registerMetric } from "../core/metric-registry";
import { filterPairs, makeCountResult } from "./_helpers";

registerMetric({
  id: "crosses",
  label: "Crosses",
  category: "passing",
  compute: (ctx) =>
    makeCountResult(
      "crosses",
      "Crosses",
      "passing",
      filterPairs(ctx, (p) => p.event.event_type === "cross"),
    ),
});
