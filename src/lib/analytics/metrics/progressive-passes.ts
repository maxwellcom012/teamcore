import { registerMetric } from "../core/metric-registry";
import { filterPairs, isPassType, makeCountResult } from "./_helpers";

registerMetric({
  id: "progressive_passes",
  label: "Progressive Passes",
  category: "passing",
  tags: ["progression"],
  description: "Passes that meaningfully advance the ball toward the opponent goal.",
  compute: (ctx) =>
    makeCountResult(
      "progressive_passes",
      "Progressive Passes",
      "passing",
      filterPairs(ctx, (p) => isPassType(p.event.event_type) && p.context.isProgressive),
    ),
});
