import { registerMetric } from "../core/metric-registry";
import { defensiveActionPairs, pressZoneOf } from "./_press-helpers";
import { ratio } from "./_stats-helpers";

registerMetric({
  id: "low_block_pct",
  label: "Low Block %",
  category: "defensive",
  tags: ["style", "pressing"],
  description: "Share of defensive actions occurring in the defensive third (0..1).",
  compute: (ctx) => {
    const defs = defensiveActionPairs(ctx);
    const n = defs.filter((p) => pressZoneOf(p) === "low").length;
    return {
      metricId: "low_block_pct",
      label: "Low Block %",
      category: "defensive",
      total: defs.length,
      value: ratio(n, defs.length),
    };
  },
});
