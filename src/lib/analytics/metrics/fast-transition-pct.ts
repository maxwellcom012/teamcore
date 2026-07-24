import { registerMetric } from "../core/metric-registry";
import { getAttackingTransitions, isFastAttack } from "./_transition-helpers";
import { ratio } from "./_stats-helpers";

registerMetric({
  id: "fast_transition_pct",
  label: "Fast Transition %",
  category: "attacking",
  tags: ["style", "transition"],
  description: "Share of attacking transitions classified as fast attacks (0..1).",
  compute: (ctx) => {
    const trans = getAttackingTransitions(ctx);
    const n = trans.filter(isFastAttack).length;
    return {
      metricId: "fast_transition_pct",
      label: "Fast Transition %",
      category: "attacking",
      total: trans.length,
      value: ratio(n, trans.length),
    };
  },
});
