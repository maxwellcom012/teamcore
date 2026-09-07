import { registerMetric } from "../core/metric-registry";
import { makeCountResult } from "./_helpers";
import { recoveryPairs } from "./_defensive-helpers";

// Pressing regain: a ball recovery in the middle or attacking third — i.e.
// not in our own defensive third. Aligns with high-press analytics norms.
registerMetric({
  id: "pressing_regains",
  label: "Pressing Regains",
  category: "defensive",
  tags: ["pressing", "turnover"],
  description: "Ball recoveries outside our defensive third — the outcome of high pressing.",
  compute: (ctx) =>
    makeCountResult(
      "pressing_regains",
      "Pressing Regains",
      "defensive",
      recoveryPairs(ctx).filter((p) => p.context.startThird !== "defensive"),
    ),
});
