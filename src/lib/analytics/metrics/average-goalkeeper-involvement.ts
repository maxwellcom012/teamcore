import { registerMetric } from "../core/metric-registry";
import { OWN_SIX_YARD_BOX } from "@/lib/pitch-orientation";
import { meanBy } from "./_stats-helpers";

// Heuristic: with no player-role data, GK involvement is proxied by the
// count of events per possession whose start position sits inside our own
// six-yard box, or events explicitly tagged as goalkeeper_action.
function isGoalkeeperEventLike(p: {
  context: { start: { x: number; y: number } | null };
  event: { event_type?: string };
}): boolean {
  if (p.event.event_type === "goalkeeper_action") return true;
  const s = p.context.start;
  if (!s) return false;
  return (
    s.x >= OWN_SIX_YARD_BOX.xMin &&
    s.x <= OWN_SIX_YARD_BOX.xMax &&
    s.y >= OWN_SIX_YARD_BOX.yMin &&
    s.y <= OWN_SIX_YARD_BOX.yMax
  );
}

registerMetric({
  id: "average_goalkeeper_involvement",
  label: "Average Goalkeeper Involvement",
  category: "possession",
  tags: ["style", "build_up", "heuristic"],
  description: "Mean count of goalkeeper-proxy events per possession.",
  compute: (ctx) => {
    const perPoss = new Map<string, number>();
    for (const p of ctx.pairs) {
      const pid = p.event.possession_id;
      if (!pid) continue;
      const c = perPoss.get(pid) ?? 0;
      perPoss.set(pid, c + (isGoalkeeperEventLike(p) ? 1 : 0));
    }
    const counts: number[] = [];
    for (const poss of ctx.possessions) counts.push(perPoss.get(poss.possessionId) ?? 0);
    return {
      metricId: "average_goalkeeper_involvement",
      label: "Average Goalkeeper Involvement",
      category: "possession",
      total: ctx.possessions.length,
      value: meanBy(counts, (v) => v),
      meta: { heuristic: true },
    };
  },
});
