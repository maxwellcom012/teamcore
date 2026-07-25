import { registerMetric } from "../core/metric-registry";
import { filterPairs, isPassPair, makeCountResult } from "./_helpers";

registerMetric({
  id: "passes_into_penalty_area",
  label: "Passes Into Penalty Area",
  category: "passing",
  tags: ["progression", "entries", "chance_creation"],
  description: "Passes whose start is outside the opponent penalty area and end is inside it.",
  compute: (ctx) =>
    makeCountResult(
      "passes_into_penalty_area",
      "Passes Into Penalty Area",
      "passing",
      filterPairs(ctx, (p) => isPassPair(p) && p.context.enteredPenaltyArea),
    ),
});
