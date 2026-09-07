import { registerMetric } from "../core/metric-registry";
import { getAttackingTransitions, isCounterAttack } from "./_transition-helpers";
import { endsWithShot } from "./_chance-helpers";

registerMetric({
  id: "counter_attack_chances",
  label: "Counter Attack Chances",
  category: "attacking",
  tags: ["style", "chance_creation", "transition"],
  description: "Counter-attack possessions that end in a shot.",
  compute: (ctx) => {
    const trans = getAttackingTransitions(ctx).filter(isCounterAttack);
    const n = trans.filter((a) => endsWithShot(a, ctx)).length;
    return {
      metricId: "counter_attack_chances",
      label: "Counter Attack Chances",
      category: "attacking",
      total: n,
      meta: { heuristic: true },
    };
  },
});
