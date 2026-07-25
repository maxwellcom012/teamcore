import { registerMetric } from "../core/metric-registry";
import {
  COUNTER_ATTACK_MAX_PASSES,
  COUNTER_ATTACK_MAX_SECONDS,
  getAttackingTransitions,
  isCounterAttack,
} from "./_transition-helpers";

registerMetric({
  id: "counter_attacks",
  label: "Counter Attacks",
  category: "attacking",
  tags: ["transition"],
  description: "Attacking transitions reaching the penalty area in ≤ 15s and ≤ 5 passes.",
  compute: (ctx) => ({
    metricId: "counter_attacks",
    label: "Counter Attacks",
    category: "attacking",
    total: getAttackingTransitions(ctx).filter(isCounterAttack).length,
    meta: { maxSeconds: COUNTER_ATTACK_MAX_SECONDS, maxPasses: COUNTER_ATTACK_MAX_PASSES },
  }),
});
