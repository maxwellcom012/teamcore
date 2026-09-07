import { registerMetric } from "../core/metric-registry";
import { makeCountResult } from "./_helpers";
import { defensiveActionPairs } from "./_defensive-helpers";

registerMetric({
  id: "total_defensive_actions",
  label: "Total Defensive Actions",
  category: "defensive",
  tags: ["volume"],
  description:
    "All defensive actions: tackles, interceptions, clearances, blocks, duels, aerial duels and recoveries — a regain tagged twice counts once.",
  compute: (ctx) =>
    makeCountResult(
      "total_defensive_actions",
      "Total Defensive Actions",
      "defensive",
      defensiveActionPairs(ctx),
    ),
});
