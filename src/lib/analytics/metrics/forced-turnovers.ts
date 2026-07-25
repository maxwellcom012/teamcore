import { registerMetric } from "../core/metric-registry";
import { filterPairs, makeCountResult } from "./_helpers";
import { isForcedTurnover } from "./_defensive-helpers";

registerMetric({
  id: "forced_turnovers",
  label: "Forced Turnovers",
  category: "defensive",
  tags: ["turnover"],
  description:
    "Defensive actions that produced possession change: successful tackles + ball recoveries.",
  compute: (ctx) =>
    makeCountResult(
      "forced_turnovers",
      "Forced Turnovers",
      "defensive",
      filterPairs(ctx, isForcedTurnover),
    ),
});
