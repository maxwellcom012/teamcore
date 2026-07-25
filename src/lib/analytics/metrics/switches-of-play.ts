import { registerMetric } from "../core/metric-registry";
import { filterPairs, isPassPair, lateralSwing, makeCountResult } from "./_helpers";

// A switch of play is a pass that traverses a large lateral distance across
// the pitch width (x axis in normalized 0..100 space). Threshold 40 units
// (~40% of pitch width) is the common analytics convention.
const SWITCH_MIN_LATERAL = 40;

registerMetric({
  id: "switches_of_play",
  label: "Switches of Play",
  category: "passing",
  tags: ["progression", "width"],
  description: "Passes with lateral displacement ≥ 40 units across the pitch width.",
  compute: (ctx) =>
    makeCountResult(
      "switches_of_play",
      "Switches of Play",
      "passing",
      filterPairs(ctx, (p) => {
        if (!isPassPair(p)) return false;
        const swing = lateralSwing(p);
        return swing != null && swing >= SWITCH_MIN_LATERAL;
      }),
    ),
});
