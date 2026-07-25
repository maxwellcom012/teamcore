import { registerMetric } from "../core/metric-registry";
import { filterPairs, makeCountResult } from "./_helpers";
import { isRecovery } from "./_defensive-helpers";

registerMetric({
  id: "recoveries_opponent_half",
  label: "Recoveries in Opponent Half",
  category: "defensive",
  tags: ["pressing", "turnover"],
  description: "Ball recoveries whose start location is in the opponent half.",
  compute: (ctx) =>
    makeCountResult(
      "recoveries_opponent_half",
      "Recoveries in Opponent Half",
      "defensive",
      filterPairs(ctx, (p) => isRecovery(p) && p.context.startHalf === "opponent"),
    ),
});
