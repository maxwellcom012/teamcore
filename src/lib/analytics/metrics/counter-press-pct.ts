import { registerMetric } from "../core/metric-registry";
import { isCounterPressPair, pressingActionPairs } from "./_press-helpers";
import { ratio } from "./_stats-helpers";

registerMetric({
  id: "counter_press_pct",
  label: "Counter Press %",
  category: "defensive",
  tags: ["style", "pressing"],
  description: "Share of pressing actions that are counter-presses (0..1).",
  compute: (ctx) => {
    const press = pressingActionPairs(ctx);
    const n = press.filter(isCounterPressPair).length;
    return {
      metricId: "counter_press_pct",
      label: "Counter Press %",
      category: "defensive",
      total: press.length,
      value: ratio(n, press.length),
    };
  },
});
