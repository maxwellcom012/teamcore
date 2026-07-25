import { registerMetric } from "../core/metric-registry";
import { eventTimeSeconds } from "./_helpers";
import { isRecovery } from "./_defensive-helpers";

// Counter-press: a ball recovery that occurs within 5 seconds of us losing
// the ball. Uses chronological order of ctx.pairs and event clocks.
const COUNTER_PRESS_WINDOW_SECONDS = 5;

registerMetric({
  id: "counter_presses",
  label: "Counter Presses",
  category: "defensive",
  tags: ["pressing", "transition", "heuristic"],
  description:
    "Recoveries that occur within 5s of a ball loss — an immediate press after losing possession.",
  compute: (ctx) => {
    let count = 0;
    let lastLossTime: number | null = null;
    for (const p of ctx.pairs) {
      const t = eventTimeSeconds(p.event);
      if (p.event.event_type === "turnover_lost") {
        if (t != null) lastLossTime = t;
        continue;
      }
      if (
        isRecovery(p) &&
        lastLossTime != null &&
        t != null &&
        t - lastLossTime <= COUNTER_PRESS_WINDOW_SECONDS
      ) {
        count++;
        lastLossTime = null; // consume
      }
    }
    return {
      metricId: "counter_presses",
      label: "Counter Presses",
      category: "defensive",
      total: count,
      meta: { heuristic: true, windowSeconds: COUNTER_PRESS_WINDOW_SECONDS },
    };
  },
});
