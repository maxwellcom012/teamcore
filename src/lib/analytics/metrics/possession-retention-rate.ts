import { registerMetric } from "../core/metric-registry";
import { passRatioTotals } from "./_helpers";
import { ratio } from "./_stats-helpers";

// Retention rate = successful passes / total passes. Distinct id from
// `pass_accuracy` so both contracts co-exist under different tags: this one
// keeps every attempt in the denominator on purpose (a lost ball is a lost
// ball, tagged result or not). Counts still come from the shared taxonomy.
registerMetric({
  id: "possession_retention_rate",
  label: "Possession Retention Rate",
  category: "possession",
  tags: ["style"],
  description: "Successful passes divided by total passes (0..1).",
  compute: (ctx) => {
    const { attempts, successful } = passRatioTotals(ctx);
    return {
      metricId: "possession_retention_rate",
      label: "Possession Retention Rate",
      category: "possession",
      total: attempts,
      successful,
      unsuccessful: attempts - successful,
      value: ratio(successful, attempts),
    };
  },
});
