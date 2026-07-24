import { registerMetric } from "../core/metric-registry";
import { ratio } from "./_stats-helpers";

// Aggression = (tackles + defensive_duels) per possession.
registerMetric({
  id: "defensive_aggression",
  label: "Defensive Aggression",
  category: "defensive",
  tags: ["style"],
  description: "Tackles + defensive duels per possession.",
  compute: (ctx) => {
    let n = 0;
    for (const p of ctx.pairs) {
      const t = p.event.event_type;
      if (t === "tackle" || t === "defensive_duel") n++;
    }
    return {
      metricId: "defensive_aggression",
      label: "Defensive Aggression",
      category: "defensive",
      total: n,
      value: ratio(n, ctx.possessions.length),
    };
  },
});
