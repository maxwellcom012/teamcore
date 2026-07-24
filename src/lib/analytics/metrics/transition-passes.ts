import { registerMetric } from "../core/metric-registry";
import { getAttackingTransitions, transitionPasses } from "./_transition-helpers";

registerMetric({
  id: "transition_passes",
  label: "Transition Passes",
  category: "passing",
  tags: ["transition"],
  description: "Total passes played inside attacking transitions.",
  compute: (ctx) => {
    let total = 0;
    for (const t of getAttackingTransitions(ctx)) total += transitionPasses(t).length;
    return {
      metricId: "transition_passes",
      label: "Transition Passes",
      category: "passing",
      total,
    };
  },
});
