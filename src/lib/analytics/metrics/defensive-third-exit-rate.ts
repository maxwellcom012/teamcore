import { registerMetric } from "../core/metric-registry";
import { getBuildUps } from "./_buildup-helpers";
import { ratio } from "./_stats-helpers";

// A build-up "exits" the defensive third when its endThird is beyond
// defensive (middle or attacking) — the possession moved play forward out of
// its own third at least once.
registerMetric({
  id: "defensive_third_exit_rate",
  label: "Defensive Third Exit Rate",
  category: "possession",
  tags: ["style", "build_up"],
  description: "Share of build-ups whose end position leaves the defensive third (0..1).",
  compute: (ctx) => {
    const bups = getBuildUps(ctx);
    const exited = bups.filter((p) => p.endThird === "middle" || p.endThird === "attacking").length;
    return {
      metricId: "defensive_third_exit_rate",
      label: "Defensive Third Exit Rate",
      category: "possession",
      total: bups.length,
      value: ratio(exited, bups.length),
    };
  },
});
