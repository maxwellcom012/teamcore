import { registerMetric } from "../core/metric-registry";
import { filterPairs, makeCountResult } from "./_helpers";

registerMetric({
  id: "penalty_area_entries",
  label: "Penalty Area Entries",
  category: "attacking",
  tags: ["progression", "chance_creation"],
  compute: (ctx) =>
    makeCountResult(
      "penalty_area_entries",
      "Penalty Area Entries",
      "attacking",
      filterPairs(ctx, (p) => p.context.enteredPenaltyArea),
    ),
});
