import { registerMetric } from "../core/metric-registry";
import { getAttackingTransitions, getDefensiveTransitions } from "./_transition-helpers";
import { meanBy } from "./_stats-helpers";

// Mean duration across both attacking and defensive transitions.
registerMetric({
  id: "average_transition_duration",
  label: "Average Transition Duration",
  category: "possession",
  tags: ["style", "transition"],
  description: "Mean duration in seconds across attacking and defensive transitions.",
  compute: (ctx) => {
    const all = [...getAttackingTransitions(ctx), ...getDefensiveTransitions(ctx)];
    return {
      metricId: "average_transition_duration",
      label: "Average Transition Duration",
      category: "possession",
      total: all.length,
      value: meanBy(all, (a) => a.durationSeconds),
    };
  },
});
