import { registerMetric } from "../core/metric-registry";
import { filterPairs, isPassPair, isSuccess } from "./_helpers";
import { ratio } from "./_stats-helpers";

// Retention rate = successful passes / total passes. Distinct id from
// `pass_accuracy` so both contracts co-exist under different tags.
registerMetric({
  id: "possession_retention_rate",
  label: "Possession Retention Rate",
  category: "possession",
  tags: ["style"],
  description: "Successful passes divided by total passes (0..1).",
  compute: (ctx) => {
    const passes = filterPairs(ctx, isPassPair);
    const ok = passes.filter((p) => isSuccess(p.event.outcome)).length;
    return {
      metricId: "possession_retention_rate",
      label: "Possession Retention Rate",
      category: "possession",
      total: passes.length,
      successful: ok,
      unsuccessful: passes.length - ok,
      value: ratio(ok, passes.length),
    };
  },
});
