import { registerMetric } from "../core/metric-registry";
import { getAttackingTransitions } from "./_transition-helpers";

registerMetric({
  id: "transition_entries_penalty_area",
  label: "Transition Entries Into Penalty Area",
  category: "attacking",
  tags: ["transition", "entries", "chance_creation"],
  compute: (ctx) => ({
    metricId: "transition_entries_penalty_area",
    label: "Transition Entries Into Penalty Area",
    category: "attacking",
    total: getAttackingTransitions(ctx).filter((t) => t.possession.reachedPenaltyArea).length,
  }),
});
