import { registerMetric } from "../core/metric-registry";
import { possessionsEndingWithShot } from "./_chance-helpers";

// Cross-created chance = shot-ending possession containing at least one
// cross. Heuristic — approximates cross → shot chains without xG data.
registerMetric({
  id: "cross_created_chances",
  label: "Cross Created Chances",
  category: "attacking",
  tags: ["style", "chance_creation"],
  description: "Shot-ending possessions containing at least one cross.",
  compute: (ctx) => {
    const shots = possessionsEndingWithShot(ctx);
    const n = shots.filter((a) => a.pairs.some((p) => p.event.event_type === "cross")).length;
    return {
      metricId: "cross_created_chances",
      label: "Cross Created Chances",
      category: "attacking",
      total: n,
      meta: { heuristic: true },
    };
  },
});
