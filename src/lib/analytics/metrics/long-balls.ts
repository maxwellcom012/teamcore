import { registerMetric } from "../core/metric-registry";
import { filterPairs, makeCountResult } from "./_helpers";

registerMetric({
  id: "long_balls",
  label: "Long Balls",
  category: "passing",
  compute: (ctx) =>
    makeCountResult(
      "long_balls",
      "Long Balls",
      "passing",
      filterPairs(ctx, (p) => p.event.event_type === "long_ball"),
    ),
});
