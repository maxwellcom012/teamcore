import { registerMetric } from "../core/metric-registry";
import { passLength } from "./_helpers";
import { ratio, sumBy } from "./_stats-helpers";

// Directness Index = total forward distance / total path length across pass
// events. Higher = more direct. Heuristic because ignores off-ball movement.
registerMetric({
  id: "directness_index",
  label: "Directness Index",
  category: "possession",
  tags: ["progression"],
  description: "Total forward progress divided by total pass path length (0..1).",
  compute: (ctx) => {
    const passPairs = ctx.pairs.filter(
      (p) =>
        p.event.event_type?.startsWith("pass") ||
        p.event.event_type === "cross" ||
        p.event.event_type === "long_ball" ||
        p.event.event_type === "through_ball",
    );
    const forward = sumBy(passPairs, (p) =>
      p.context.distanceGain != null && p.context.distanceGain > 0 ? p.context.distanceGain : 0,
    );
    const path = sumBy(passPairs, (p) => passLength(p));
    return {
      metricId: "directness_index",
      label: "Directness Index",
      category: "possession",
      total: passPairs.length,
      value: ratio(forward, path),
      meta: { heuristic: true },
    };
  },
});
