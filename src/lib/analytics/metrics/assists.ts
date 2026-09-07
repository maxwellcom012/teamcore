import { registerMetric } from "../core/metric-registry";
import type { EventPair } from "../core/analytics-context";
import type { MetricResult } from "../core/metric-result";
import { groupByPlayer, isSuccess, pairsByPossession } from "./_helpers";
import { isGoalEvent, isShotAttempt } from "@/lib/matches/outcome-classification";

// Heuristic (schema-only, no metadata field): an assist is a successful key
// pass immediately followed within the same possession by a shot resulting in
// a goal. Without a goal outcome, falls back to any shot — future work can
// replace this with a metadata.goal flag when introduced.
function isGoalShot(p: EventPair): boolean {
  if (!isShotAttempt(p.event)) return false;
  // A goal is the result of a shot; success falls back to the shared reading.
  return isGoalEvent(p.event) || isSuccess(p.event.outcome, p.event.event_type);
}

function findAssists(ctx: Parameters<typeof pairsByPossession>[0]): EventPair[] {
  const byPoss = pairsByPossession(ctx);
  const out: EventPair[] = [];
  for (const chain of byPoss.values()) {
    for (let i = 0; i < chain.length - 1; i++) {
      const cur = chain[i];
      const next = chain[i + 1];
      if (cur.event.event_type === "pass_key" && isSuccess(cur.event.outcome) && isGoalShot(next)) {
        out.push(cur);
      }
    }
  }
  return out;
}

registerMetric({
  id: "assists",
  label: "Assists",
  category: "attacking",
  tags: ["chance_creation", "goal_involvement"],
  description: "Successful key pass immediately preceding a goal in the same possession.",
  compute: (ctx): MetricResult => {
    const pairs = findAssists(ctx);
    return {
      metricId: "assists",
      label: "Assists",
      category: "attacking",
      total: pairs.length,
      breakdownByPlayer: groupByPlayer(pairs),
    };
  },
});
