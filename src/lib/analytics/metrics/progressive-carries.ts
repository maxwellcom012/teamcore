import { registerMetric } from "../core/metric-registry";
import { filterPairs, makeCountResult } from "./_helpers";

registerMetric({
  id: "progressive_carries",
  label: "Progressive Carries",
  category: "carrying",
  tags: ["progression"],
  compute: (ctx) =>
    makeCountResult(
      "progressive_carries",
      "Progressive Carries",
      "carrying",
      filterPairs(ctx, (p) => p.event.event_type === "dribble" && p.context.isProgressive),
    ),
});
