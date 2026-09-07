import { registerMetric } from "../core/metric-registry";
import type { EventPair } from "../core/analytics-context";
import type { MetricResult } from "../core/metric-result";
import { groupByPlayer, isPassPair, isSuccess, pairsByPossession } from "./_helpers";
import { isGoalEvent } from "@/lib/matches/outcome-classification";

// A pre-assist is the successful pass that directly precedes an assist within
// the same possession. Uses the same assist heuristic (successful key pass →
// goal shot) defined by the assists metric.
function isGoalShot(p: EventPair): boolean {
  if (p.event.event_type !== "shot") return false;
  return isGoalEvent(p.event) || isSuccess(p.event.outcome, p.event.event_type);
}

registerMetric({
  id: "pre_assists",
  label: "Pre-Assists",
  category: "attacking",
  tags: ["chance_creation", "build_up"],
  description: "Successful pass directly preceding an assist in the same possession.",
  compute: (ctx): MetricResult => {
    const byPoss = pairsByPossession(ctx);
    const out: EventPair[] = [];
    for (const chain of byPoss.values()) {
      for (let i = 0; i < chain.length - 2; i++) {
        const prev = chain[i];
        const assist = chain[i + 1];
        const shot = chain[i + 2];
        if (
          isPassPair(prev) &&
          isSuccess(prev.event.outcome) &&
          assist.event.event_type === "pass_key" &&
          isSuccess(assist.event.outcome) &&
          isGoalShot(shot)
        ) {
          out.push(prev);
        }
      }
    }
    return {
      metricId: "pre_assists",
      label: "Pre-Assists",
      category: "attacking",
      total: out.length,
      breakdownByPlayer: groupByPlayer(out),
    };
  },
});
