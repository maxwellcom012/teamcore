import { registerMetric } from "../core/metric-registry";
import { inOpponentPenaltyArea } from "@/lib/pitch-orientation";
import { ratio } from "./_stats-helpers";

// Heuristic cut-back: cross whose start point is inside the opponent penalty
// area and whose end point moves backward (end.y < start.y). Approximates
// pull-backs from the byline into the box's edge.
registerMetric({
  id: "cut_back_frequency",
  label: "Cut-back Frequency",
  category: "attacking",
  tags: ["style"],
  description: "Cross events starting inside the opponent box and moving backward, per possession.",
  compute: (ctx) => {
    let n = 0;
    for (const p of ctx.pairs) {
      if (p.event.event_type !== "cross") continue;
      const s = p.context.start,
        e = p.context.end;
      if (!s || !e) continue;
      if (inOpponentPenaltyArea(s) && e.y < s.y) n++;
    }
    return {
      metricId: "cut_back_frequency",
      label: "Cut-back Frequency",
      category: "attacking",
      total: n,
      value: ratio(n, ctx.possessions.length),
      meta: { heuristic: true },
    };
  },
});
