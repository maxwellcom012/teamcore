import { registerMetric } from "../core/metric-registry";
import { getAttackingTransitions } from "./_transition-helpers";
import { meanBy } from "./_stats-helpers";

// Transition Directness = mean forward gain per event across attacking
// transitions. Higher = faster vertical progress once possession is won.
registerMetric({
  id: "transition_directness",
  label: "Transition Directness",
  category: "attacking",
  tags: ["style", "transition"],
  description: "Mean forward gain per event across attacking transitions.",
  compute: (ctx) => {
    const trans = getAttackingTransitions(ctx);
    return {
      metricId: "transition_directness",
      label: "Transition Directness",
      category: "attacking",
      total: trans.length,
      value: meanBy(trans, (a) =>
        a.possession.eventCount > 0
          ? a.possession.totalDistanceGain / a.possession.eventCount
          : null,
      ),
      meta: { heuristic: true },
    };
  },
});
