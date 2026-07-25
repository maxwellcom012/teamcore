import { registerMetric } from "../core/metric-registry";
import { filterPairs, makeCountResult } from "./_helpers";
import { isProgressiveActionPair } from "./_progression-helpers";

registerMetric({
  id: "progressive_actions",
  label: "Progressive Actions",
  category: "attacking",
  tags: ["progression"],
  description:
    "Progressive passes + progressive carries — every meaningful advance toward the opponent goal.",
  compute: (ctx) =>
    makeCountResult(
      "progressive_actions",
      "Progressive Actions",
      "attacking",
      filterPairs(ctx, isProgressiveActionPair),
    ),
});
