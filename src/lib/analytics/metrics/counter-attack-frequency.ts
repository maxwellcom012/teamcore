import { registerMetric } from "../core/metric-registry";
import { getAttackingTransitions, isCounterAttack } from "./_transition-helpers";
import { ratio } from "./_stats-helpers";

registerMetric({
  id: "counter_attack_frequency",
  label: "Counter Attack Frequency",
  category: "attacking",
  tags: ["style", "transition"],
  description: "Counter attacks per possession.",
  compute: (ctx) => {
    const n = getAttackingTransitions(ctx).filter(isCounterAttack).length;
    return {
      metricId: "counter_attack_frequency",
      label: "Counter Attack Frequency",
      category: "attacking",
      total: n,
      value: ratio(n, ctx.possessions.length),
    };
  },
});
