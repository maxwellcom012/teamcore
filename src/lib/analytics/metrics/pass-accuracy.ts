import { registerMetric } from "../core/metric-registry";
import { countByOutcome, filterPairs, isPassPair } from "./_helpers";

registerMetric({
  id: "pass_accuracy",
  label: "Pass Accuracy",
  category: "passing",
  tags: ["efficiency"],
  description: "Ratio of successful to attempted passes (0..1).",
  compute: (ctx) => {
    const pairs = filterPairs(ctx, isPassPair);
    const { total, successful, unsuccessful } = countByOutcome(pairs);
    const decided = successful + unsuccessful;
    const successRate = decided > 0 ? successful / decided : undefined;
    return {
      metricId: "pass_accuracy",
      label: "Pass Accuracy",
      category: "passing",
      total,
      successful,
      unsuccessful,
      successRate,
      value: successRate,
    };
  },
});
