import { registerMetric } from "../core/metric-registry";
import {
  FAST_ATTACK_MAX_SECONDS,
  getAttackingTransitions,
  isFastAttack,
} from "./_transition-helpers";

registerMetric({
  id: "fast_attacks",
  label: "Fast Attacks",
  category: "attacking",
  tags: ["transition", "tempo"],
  description: "Attacking transitions reaching the final third in ≤ 10 seconds.",
  compute: (ctx) => ({
    metricId: "fast_attacks",
    label: "Fast Attacks",
    category: "attacking",
    total: getAttackingTransitions(ctx).filter(isFastAttack).length,
    meta: { maxSeconds: FAST_ATTACK_MAX_SECONDS },
  }),
});
