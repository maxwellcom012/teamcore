import { registerMetric } from "../core/metric-registry";
import { filterPairs, isPassPair } from "./_helpers";
import { ratio, sumBy } from "./_stats-helpers";

// Verticality Index = total forward distance gained via passes divided by
// pass count. Different from directness_index (which normalizes by path
// length); this is per-pass vertical output.
registerMetric({
  id: "verticality_index",
  label: "Verticality Index",
  category: "passing",
  tags: ["style", "progression"],
  description: "Mean forward progression per pass.",
  compute: (ctx) => {
    const passes = filterPairs(ctx, isPassPair);
    const fwd = sumBy(passes, (p) =>
      p.context.distanceGain != null && p.context.distanceGain > 0 ? p.context.distanceGain : 0,
    );
    return {
      metricId: "verticality_index",
      label: "Verticality Index",
      category: "passing",
      total: passes.length,
      value: ratio(fwd, passes.length),
    };
  },
});
