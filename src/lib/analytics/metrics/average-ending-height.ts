import { registerMetric } from "../core/metric-registry";
import { meanBy } from "./_stats-helpers";
import { endY } from "./_territory-helpers";

registerMetric({
  id: "average_ending_height",
  label: "Average Ending Height",
  category: "possession",
  tags: ["territory"],
  description: "Mean end-Y in normalized coordinates (0..100 toward opponent goal).",
  compute: (ctx) => ({
    metricId: "average_ending_height",
    label: "Average Ending Height",
    category: "possession",
    total: ctx.pairs.length,
    value: meanBy(ctx.pairs, endY),
  }),
});
