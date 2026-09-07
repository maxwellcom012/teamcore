import { registerMetric } from "../core/metric-registry";
import { makeCountResult } from "./_helpers";
import { recoveryPairs } from "./_defensive-helpers";

registerMetric({
  id: "recoveries",
  label: "Ball Recoveries",
  category: "defensive",
  tags: ["turnover"],
  description:
    "Balls won back from the opposition (interceptions, won tackles and tagged turnovers won). A regain tagged twice counts once.",
  compute: (ctx) =>
    makeCountResult("recoveries", "Ball Recoveries", "defensive", recoveryPairs(ctx)),
});
