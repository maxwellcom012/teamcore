import { registerMetric } from "../core/metric-registry";
import { possessionsEndingWithShot } from "./_chance-helpers";
import { isPassPair } from "./_helpers";

const COMBINATION_MIN_PASSES = 3;

// Combination chance = shot-ending possession with ≥ 3 passes and no crosses/
// through balls — i.e. built through short combinations.
registerMetric({
  id: "combination_chances",
  label: "Combination Chances",
  category: "attacking",
  tags: ["style", "chance_creation"],
  description: `Shot-ending possessions built through ≥ ${COMBINATION_MIN_PASSES} passes without cross / through ball.`,
  compute: (ctx) => {
    const shots = possessionsEndingWithShot(ctx);
    let n = 0;
    for (const a of shots) {
      const passes = a.pairs.filter(isPassPair).length;
      if (passes < COMBINATION_MIN_PASSES) continue;
      const specialised = a.pairs.some(
        (p) => p.event.event_type === "cross" || p.event.event_type === "through_ball",
      );
      if (!specialised) n++;
    }
    return {
      metricId: "combination_chances",
      label: "Combination Chances",
      category: "attacking",
      total: n,
      meta: { heuristic: true, minPasses: COMBINATION_MIN_PASSES },
    };
  },
});
