import { registerMetric } from "../core/metric-registry";
import { makeCountResult } from "./_helpers";
import { recoveryPairs } from "./_defensive-helpers";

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
      recoveryPairs(ctx).filter((p) => p.context.startHalf === "opponent"),
    ),
});
