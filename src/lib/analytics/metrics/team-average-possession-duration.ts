import { registerMetric } from "../core/metric-registry";
import { buildPossessionAggregates } from "./_possession-helpers";
import { mean } from "./_helpers";

// Team-Style variant of average possession duration. The existing
// `average_possession_duration` metric contract is unchanged; this one is
// registered under a distinct id per the Team Style group.
registerMetric({
  id: "team_average_possession_duration",
  label: "Average Possession Duration (Team Style)",
  category: "possession",
  tags: ["style", "tempo"],
  description: "Mean possession duration in seconds — Team Style rendition.",
  compute: (ctx) => {
    const durs: number[] = [];
    for (const a of buildPossessionAggregates(ctx)) {
      if (a.durationSeconds != null) durs.push(a.durationSeconds);
    }
    return {
      metricId: "team_average_possession_duration",
      label: "Average Possession Duration (Team Style)",
      category: "possession",
      total: durs.length,
      value: mean(durs),
    };
  },
});
