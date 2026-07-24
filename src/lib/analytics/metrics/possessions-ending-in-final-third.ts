import { registerMetric } from "../core/metric-registry";

// A possession ends in the final third when its last event's end (or start
// as fallback) is in the attacking third — this is the possession's endThird.
registerMetric({
  id: "possessions_ending_in_final_third",
  label: "Possessions Ending In Final Third",
  category: "possession",
  tags: ["territory"],
  description: "Possessions whose final event ends in the attacking third.",
  compute: (ctx) => ({
    metricId: "possessions_ending_in_final_third",
    label: "Possessions Ending In Final Third",
    category: "possession",
    total: ctx.possessions.filter((p) => p.endThird === "attacking").length,
  }),
});
