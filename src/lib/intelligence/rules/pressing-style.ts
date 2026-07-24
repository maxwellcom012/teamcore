// Pressing Identity rules.

import { registerIntelligenceRule } from "../core/intelligence-registry";
import {
  HIGH_PRESS_PCT_HI,
  PRESSING_INTENSITY_HI,
  PRESSING_INTENSITY_LO,
  COUNTER_PRESS_PCT_HI,
  CONFIDENCE_SPAN_DEFAULT,
} from "../helpers/thresholds";
import { confidenceFromThreshold } from "../helpers/confidence";
import { buildFinding, combine, readMetric, support } from "../helpers/scoring";

registerIntelligenceRule({
  id: "pressing.high_press_team",
  category: "pressing",
  evaluate: (ctx) => {
    const pct = readMetric(ctx, "high_press_pct");
    const intensity = readMetric(ctx, "pressing_intensity_index");
    if (pct == null && intensity == null) return null;
    const c1 = pct != null ? confidenceFromThreshold(pct, HIGH_PRESS_PCT_HI, "above") : 0;
    const c2 = intensity != null ? confidenceFromThreshold(intensity, PRESSING_INTENSITY_HI, "above") : 0;
    const confidence = combine([c1, c2].filter((v) => v > 0));
    if (confidence <= 0) return null;
    return buildFinding({
      ruleId: "pressing.high_press_team",
      category: "pressing",
      title: "High Press Team",
      description: "Presses actively high up the pitch to force turnovers.",
      confidence,
      supporting: [
        support(ctx, "high_press_pct"),
        support(ctx, "pressing_intensity_index"),
        support(ctx, "pressing_regains"),
      ],
    });
  },
});

registerIntelligenceRule({
  id: "pressing.counter_pressing",
  category: "pressing",
  evaluate: (ctx) => {
    const v = readMetric(ctx, "counter_press_pct");
    if (v == null) return null;
    const confidence = confidenceFromThreshold(v, COUNTER_PRESS_PCT_HI, "above", CONFIDENCE_SPAN_DEFAULT);
    if (confidence <= 0) return null;
    return buildFinding({
      ruleId: "pressing.counter_pressing",
      category: "pressing",
      title: "Counter-pressing Team",
      description: "Reacts to lost balls with immediate collective pressure.",
      confidence,
      supporting: [
        support(ctx, "counter_press_pct"),
        support(ctx, "counter_presses"),
      ],
    });
  },
});

registerIntelligenceRule({
  id: "pressing.passive_pressing",
  category: "pressing",
  evaluate: (ctx) => {
    const v = readMetric(ctx, "pressing_intensity_index");
    if (v == null) return null;
    const confidence = confidenceFromThreshold(v, PRESSING_INTENSITY_LO, "below");
    if (confidence <= 0) return null;
    return buildFinding({
      ruleId: "pressing.passive_pressing",
      category: "pressing",
      title: "Passive Pressing",
      description: "Rarely commits to aggressive pressure; content to hold shape.",
      confidence,
      supporting: [support(ctx, "pressing_intensity_index")],
    });
  },
});
