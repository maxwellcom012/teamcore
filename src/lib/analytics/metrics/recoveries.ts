import { registerMetric } from "../core/metric-registry";
import { filterPairs, makeCountResult } from "./_helpers";
import { isRecovery } from "./_defensive-helpers";

registerMetric({
  id: "recoveries",
  label: "Ball Recoveries",
  category: "defensive",
  tags: ["turnover"],
  description: "Balls recovered from the opposition (event_type = turnover_won).",
  compute: (ctx) =>
    makeCountResult("recoveries", "Ball Recoveries", "defensive", filterPairs(ctx, isRecovery)),
});
