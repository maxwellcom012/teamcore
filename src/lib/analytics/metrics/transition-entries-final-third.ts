import { registerMetric } from "../core/metric-registry";
import { getAttackingTransitions } from "./_transition-helpers";

registerMetric({
  id: "transition_entries_final_third",
  label: "Transition Entries Into Final Third",
  category: "attacking",
  tags: ["transition", "entries"],
  compute: (ctx) => ({
    metricId: "transition_entries_final_third",
    label: "Transition Entries Into Final Third",
    category: "attacking",
    total: getAttackingTransitions(ctx).filter((t) => t.possession.reachedFinalThird).length,
  }),
});
