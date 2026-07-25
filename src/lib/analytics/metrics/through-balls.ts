import { registerMetric } from "../core/metric-registry";
import { filterPairs, makeCountResult } from "./_helpers";

registerMetric({
  id: "through_balls",
  label: "Through Balls",
  category: "passing",
  compute: (ctx) =>
    makeCountResult(
      "through_balls",
      "Through Balls",
      "passing",
      filterPairs(ctx, (p) => p.event.event_type === "through_ball"),
    ),
});
