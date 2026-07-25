import { registerMetric } from "../core/metric-registry";
import { filterPairs, makeCountResult } from "./_helpers";
import { isCarryPair } from "./_progression-helpers";

registerMetric({
  id: "carries_into_penalty_area",
  label: "Carries Into Penalty Area",
  category: "carrying",
  tags: ["progression", "entries", "chance_creation"],
  compute: (ctx) =>
    makeCountResult(
      "carries_into_penalty_area",
      "Carries Into Penalty Area",
      "carrying",
      filterPairs(ctx, (p) => isCarryPair(p) && p.context.enteredPenaltyArea),
    ),
});
