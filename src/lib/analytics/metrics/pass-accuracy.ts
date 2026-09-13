import { registerMetric } from "../core/metric-registry";
import { passRatioTotals } from "./_helpers";

registerMetric({
  id: "pass_accuracy",
  label: "Pass Accuracy",
  category: "passing",
  tags: ["efficiency"],
  description: "Ratio of successful to attempted passes (0..1).",
  compute: (ctx) => {
    // Counts come from the shared pass taxonomy; only the 0..1 scale of this
    // metric's contract is applied here.
    const { attempts, successful, unsuccessful, accuracy } = passRatioTotals(ctx);
    const successRate = accuracy == null ? undefined : accuracy / 100;
    return {
      metricId: "pass_accuracy",
      label: "Pass Accuracy",
      category: "passing",
      total: attempts,
      successful,
      unsuccessful,
      successRate,
      value: successRate,
    };
  },
});
