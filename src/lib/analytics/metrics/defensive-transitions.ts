import { registerMetric } from "../core/metric-registry";
import { getDefensiveTransitions } from "./_transition-helpers";

registerMetric({
  id: "defensive_transitions",
  label: "Defensive Transitions",
  category: "possession",
  tags: ["transition"],
  description:
    "Possessions ending with a ball loss (turnover_lost) — the moment we must reorganize defensively.",
  compute: (ctx) => ({
    metricId: "defensive_transitions",
    label: "Defensive Transitions",
    category: "possession",
    total: getDefensiveTransitions(ctx).length,
  }),
});
