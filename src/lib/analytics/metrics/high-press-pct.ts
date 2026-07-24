import { registerMetric } from "../core/metric-registry";
import { defensiveActionPairs, pressZoneOf } from "./_press-helpers";
import { ratio } from "./_stats-helpers";

registerMetric({
  id: "high_press_pct",
  label: "High Press %",
  category: "defensive",
  tags: ["style", "pressing"],
  description: "Share of defensive actions occurring in the attacking third (0..1).",
  compute: (ctx) => {
    const defs = defensiveActionPairs(ctx);
    const n = defs.filter((p) => pressZoneOf(p) === "high").length;
    return {
      metricId: "high_press_pct",
      label: "High Press %",
      category: "defensive",
      total: defs.length,
      value: ratio(n, defs.length),
    };
  },
});
