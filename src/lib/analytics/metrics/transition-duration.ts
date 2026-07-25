import { registerMetric } from "../core/metric-registry";
import { mean } from "./_helpers";
import { getAttackingTransitions } from "./_transition-helpers";

registerMetric({
  id: "transition_duration",
  label: "Average Transition Duration",
  category: "possession",
  tags: ["transition", "tempo"],
  description: "Mean duration in seconds of attacking transitions.",
  compute: (ctx) => {
    const durs: number[] = [];
    for (const t of getAttackingTransitions(ctx))
      if (t.durationSeconds != null) durs.push(t.durationSeconds);
    return {
      metricId: "transition_duration",
      label: "Average Transition Duration",
      category: "possession",
      total: durs.length,
      value: mean(durs),
    };
  },
});
