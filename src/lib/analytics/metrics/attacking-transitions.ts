import { registerMetric } from "../core/metric-registry";
import { getAttackingTransitions } from "./_transition-helpers";

registerMetric({
  id: "attacking_transitions",
  label: "Attacking Transitions",
  category: "possession",
  tags: ["transition"],
  description: "Possessions beginning with a ball recovery (turnover_won).",
  compute: (ctx) => ({
    metricId: "attacking_transitions",
    label: "Attacking Transitions",
    category: "possession",
    total: getAttackingTransitions(ctx).length,
  }),
});
