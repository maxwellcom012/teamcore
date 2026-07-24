import { registerMetric } from "../core/metric-registry";
import { defensiveActionPairs, pressZoneOf } from "./_press-helpers";
import { ratio } from "./_stats-helpers";

registerMetric({
  id: "mid_block_pct",
  label: "Mid Block %",
  category: "defensive",
  tags: ["style", "pressing"],
  description: "Share of defensive actions occurring in the middle third (0..1).",
  compute: (ctx) => {
    const defs = defensiveActionPairs(ctx);
    const n = defs.filter((p) => pressZoneOf(p) === "mid").length;
    return {
      metricId: "mid_block_pct",
      label: "Mid Block %",
      category: "defensive",
      total: defs.length,
      value: ratio(n, defs.length),
    };
  },
});
