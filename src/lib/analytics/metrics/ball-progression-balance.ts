import { registerMetric } from "../core/metric-registry";
import { filterPairs, isPassPair } from "./_helpers";
import { isCarryPair } from "./_progression-helpers";
import { ratio } from "./_stats-helpers";

// Balance = progressive passes / (progressive passes + progressive carries).
// 1.0 means all progression via passes; 0.0 means all via carries; 0.5 mixed.
registerMetric({
  id: "ball_progression_balance",
  label: "Ball Progression Balance",
  category: "possession",
  tags: ["style", "progression"],
  description: "Progressive passes divided by total progressive actions (0..1).",
  compute: (ctx) => {
    const progPasses = filterPairs(ctx, (p) => isPassPair(p) && p.context.isProgressive).length;
    const progCarries = filterPairs(ctx, (p) => isCarryPair(p) && p.context.isProgressive).length;
    const total = progPasses + progCarries;
    return {
      metricId: "ball_progression_balance",
      label: "Ball Progression Balance",
      category: "possession",
      total,
      value: ratio(progPasses, total),
    };
  },
});
