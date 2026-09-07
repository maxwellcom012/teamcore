import { registerMetric } from "../core/metric-registry";
import { makeCountResult } from "./_helpers";
import { recoveryPairs } from "./_defensive-helpers";

registerMetric({
  id: "forced_turnovers",
  label: "Forced Turnovers",
  category: "defensive",
  tags: ["turnover"],
  description:
    "Defensive actions that produced possession change — the same shared recovery definition, counted once per regain.",
  compute: (ctx) =>
    makeCountResult("forced_turnovers", "Forced Turnovers", "defensive", recoveryPairs(ctx)),
});
