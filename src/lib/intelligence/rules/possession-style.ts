// Possession Identity rules.

import { registerIntelligenceRule } from "../core/intelligence-registry";
import {
  POSSESSION_PCT_HI,
  POSSESSION_PCT_LO,
  PASSES_PER_POSSESSION_HI,
  PASSES_PER_POSSESSION_LO,
  LONG_POSSESSION_PCT_HI,
  SHORT_POSSESSION_PCT_HI,
  POSSESSION_RETENTION_HI,
  CONFIDENCE_SPAN_DEFAULT,
  CONFIDENCE_SPAN_WIDE,
} from "../helpers/thresholds";
import {
  confidenceFromThreshold,
} from "../helpers/confidence";
import {
  anyHeuristic,
  buildFinding,
  combine,
  readMetric,
  support,
} from "../helpers/scoring";

registerIntelligenceRule({
  id: "possession.highly_possession_oriented",
  category: "possession",
  priority: 10,
  requires: ["possession_pct", "average_passes_per_possession"],
  evaluate: (ctx) => {
    const poss = readMetric(ctx, "possession_pct");
    const ppp = readMetric(ctx, "average_passes_per_possession");
    if (poss == null) return null;
    const c1 = confidenceFromThreshold(poss, POSSESSION_PCT_HI, "above", CONFIDENCE_SPAN_DEFAULT);
    const c2 = ppp != null ? confidenceFromThreshold(ppp, PASSES_PER_POSSESSION_HI, "above", CONFIDENCE_SPAN_WIDE) : c1;
    const confidence = combine([c1, c2]);
    if (confidence <= 0) return null;
    return buildFinding({
      ruleId: "possession.highly_possession_oriented",
      category: "possession",
      title: "Highly Possession Oriented",
      description: "Sustains long periods of ball control with multi-pass sequences.",
      confidence,
      supporting: [
        support(ctx, "possession_pct", `> ${POSSESSION_PCT_HI}`),
        support(ctx, "average_passes_per_possession", `> ${PASSES_PER_POSSESSION_HI}`),
        support(ctx, "possession_retention_rate"),
      ],
      heuristic: anyHeuristic(ctx, ["possession_pct"]),
    });
  },
});

registerIntelligenceRule({
  id: "possession.low_possession",
  category: "possession",
  priority: 11,
  evaluate: (ctx) => {
    const poss = readMetric(ctx, "possession_pct");
    if (poss == null) return null;
    const confidence = confidenceFromThreshold(poss, POSSESSION_PCT_LO, "below", CONFIDENCE_SPAN_DEFAULT);
    if (confidence <= 0) return null;
    return buildFinding({
      ruleId: "possession.low_possession",
      category: "possession",
      title: "Low Possession Team",
      description: "Concedes majority of the ball; identity relies on off-ball moments.",
      confidence,
      supporting: [support(ctx, "possession_pct", `< ${POSSESSION_PCT_LO}`)],
      heuristic: anyHeuristic(ctx, ["possession_pct"]),
    });
  },
});

registerIntelligenceRule({
  id: "possession.patient_possession",
  category: "possession",
  priority: 12,
  evaluate: (ctx) => {
    const longP = readMetric(ctx, "long_possession_pct");
    const ppp = readMetric(ctx, "average_passes_per_possession");
    if (longP == null && ppp == null) return null;
    const c1 = longP != null ? confidenceFromThreshold(longP, LONG_POSSESSION_PCT_HI, "above") : 0;
    const c2 = ppp != null ? confidenceFromThreshold(ppp, PASSES_PER_POSSESSION_HI, "above", CONFIDENCE_SPAN_WIDE) : 0;
    const confidence = combine([c1, c2].filter((v) => v > 0));
    if (confidence <= 0) return null;
    return buildFinding({
      ruleId: "possession.patient_possession",
      category: "possession",
      title: "Patient Possession",
      description: "Builds long sequences; comfortable circulating without forcing.",
      confidence,
      supporting: [
        support(ctx, "long_possession_pct"),
        support(ctx, "average_passes_per_possession"),
        support(ctx, "possession_retention_rate"),
      ],
    });
  },
});

registerIntelligenceRule({
  id: "possession.quick_possession",
  category: "possession",
  priority: 13,
  evaluate: (ctx) => {
    const shortP = readMetric(ctx, "short_possession_pct");
    const ppp = readMetric(ctx, "average_passes_per_possession");
    const c1 = shortP != null ? confidenceFromThreshold(shortP, SHORT_POSSESSION_PCT_HI, "above") : 0;
    const c2 = ppp != null ? confidenceFromThreshold(ppp, PASSES_PER_POSSESSION_LO, "below", CONFIDENCE_SPAN_WIDE) : 0;
    const confidence = combine([c1, c2].filter((v) => v > 0));
    if (confidence <= 0) return null;
    return buildFinding({
      ruleId: "possession.quick_possession",
      category: "possession",
      title: "Quick Turnover Possession",
      description: "Cycles the ball in short sequences before committing forward.",
      confidence,
      supporting: [
        support(ctx, "short_possession_pct"),
        support(ctx, "average_passes_per_possession"),
      ],
    });
  },
});

registerIntelligenceRule({
  id: "possession.strong_retention",
  category: "possession",
  priority: 14,
  evaluate: (ctx) => {
    const ret = readMetric(ctx, "possession_retention_rate");
    if (ret == null) return null;
    const confidence = confidenceFromThreshold(ret, POSSESSION_RETENTION_HI, "above");
    if (confidence <= 0) return null;
    return buildFinding({
      ruleId: "possession.strong_retention",
      category: "possession",
      title: "Strong Ball Retention",
      description: "Loses the ball rarely once possession is established.",
      confidence,
      supporting: [support(ctx, "possession_retention_rate")],
    });
  },
});
