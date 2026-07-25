import { registerMetric } from "../core/metric-registry";
import { FAST_ATTACK_MAX_SECONDS, getAttackingTransitions } from "./_transition-helpers";
import { ratio } from "./_stats-helpers";

// Slow transition = attacking transition whose duration exceeds the fast-
// attack threshold. Complements fast_transition_pct.
registerMetric({
  id: "slow_transition_pct",
  label: "Slow Transition %",
  category: "attacking",
  tags: ["style", "transition"],
  description: `Share of attacking transitions lasting > ${FAST_ATTACK_MAX_SECONDS}s (0..1).`,
  compute: (ctx) => {
    const trans = getAttackingTransitions(ctx);
    let n = 0,
      denom = 0;
    for (const t of trans) {
      if (t.durationSeconds == null) continue;
      denom++;
      if (t.durationSeconds > FAST_ATTACK_MAX_SECONDS) n++;
    }
    return {
      metricId: "slow_transition_pct",
      label: "Slow Transition %",
      category: "attacking",
      total: denom,
      value: ratio(n, denom),
      meta: { threshold: FAST_ATTACK_MAX_SECONDS },
    };
  },
});
