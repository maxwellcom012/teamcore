// Attacking Identity rules.

import { registerIntelligenceRule } from "../core/intelligence-registry";
import {
  WING_ATTACKS_PCT_HI,
  CENTRAL_ATTACKS_PCT_HI,
  SIDE_BIAS_GAP,
  HALF_SPACE_USAGE_HI,
  CROSSING_FREQUENCY_HI,
  THROUGH_BALL_FREQUENCY_HI,
  CUT_BACK_FREQUENCY_HI,
  CONFIDENCE_SPAN_DEFAULT,
  CONFIDENCE_SPAN_TIGHT,
} from "../helpers/thresholds";
import { confidenceFromThreshold, clamp01 } from "../helpers/confidence";
import { buildFinding, readMetric, support } from "../helpers/scoring";

registerIntelligenceRule({
  id: "attacking.wide_attacking",
  category: "attacking",
  evaluate: (ctx) => {
    const v = readMetric(ctx, "wing_attacks_pct");
    if (v == null) return null;
    const confidence = confidenceFromThreshold(v, WING_ATTACKS_PCT_HI, "above");
    if (confidence <= 0) return null;
    return buildFinding({
      ruleId: "attacking.wide_attacking",
      category: "attacking",
      title: "Wide Attacking Team",
      description: "Generates the majority of attacks through the flanks.",
      confidence,
      supporting: [
        support(ctx, "wing_attacks_pct"),
        support(ctx, "crossing_frequency"),
      ],
    });
  },
});

registerIntelligenceRule({
  id: "attacking.central_attacking",
  category: "attacking",
  evaluate: (ctx) => {
    const v = readMetric(ctx, "central_attacks_pct");
    if (v == null) return null;
    const confidence = confidenceFromThreshold(v, CENTRAL_ATTACKS_PCT_HI, "above");
    if (confidence <= 0) return null;
    return buildFinding({
      ruleId: "attacking.central_attacking",
      category: "attacking",
      title: "Central Attacking Team",
      description: "Progresses primarily through the central channels.",
      confidence,
      supporting: [
        support(ctx, "central_attacks_pct"),
        support(ctx, "half_space_usage"),
      ],
    });
  },
});

registerIntelligenceRule({
  id: "attacking.left_side_bias",
  category: "attacking",
  evaluate: (ctx) => {
    const left = readMetric(ctx, "left_side_usage");
    const right = readMetric(ctx, "right_side_usage");
    if (left == null || right == null) return null;
    const gap = left - right;
    const confidence = confidenceFromThreshold(gap, SIDE_BIAS_GAP, "above", CONFIDENCE_SPAN_TIGHT);
    if (confidence <= 0) return null;
    return buildFinding({
      ruleId: "attacking.left_side_bias",
      category: "attacking",
      title: "Strong Left-side Bias",
      description: "Attacks are skewed toward the left channel.",
      confidence,
      supporting: [
        support(ctx, "left_side_usage"),
        support(ctx, "right_side_usage"),
      ],
      meta: { gap },
    });
  },
});

registerIntelligenceRule({
  id: "attacking.right_side_bias",
  category: "attacking",
  evaluate: (ctx) => {
    const left = readMetric(ctx, "left_side_usage");
    const right = readMetric(ctx, "right_side_usage");
    if (left == null || right == null) return null;
    const gap = right - left;
    const confidence = confidenceFromThreshold(gap, SIDE_BIAS_GAP, "above", CONFIDENCE_SPAN_TIGHT);
    if (confidence <= 0) return null;
    return buildFinding({
      ruleId: "attacking.right_side_bias",
      category: "attacking",
      title: "Strong Right-side Bias",
      description: "Attacks are skewed toward the right channel.",
      confidence,
      supporting: [
        support(ctx, "right_side_usage"),
        support(ctx, "left_side_usage"),
      ],
      meta: { gap },
    });
  },
});

registerIntelligenceRule({
  id: "attacking.balanced_sides",
  category: "attacking",
  evaluate: (ctx) => {
    const left = readMetric(ctx, "left_side_usage");
    const right = readMetric(ctx, "right_side_usage");
    if (left == null || right == null) return null;
    const gap = Math.abs(left - right);
    if (gap > SIDE_BIAS_GAP * 0.5) return null;
    const confidence = clamp01(1 - gap / (SIDE_BIAS_GAP * 0.5));
    if (confidence <= 0) return null;
    return buildFinding({
      ruleId: "attacking.balanced_sides",
      category: "attacking",
      title: "Balanced Side Usage",
      description: "Distributes attacks evenly between left and right flanks.",
      confidence,
      supporting: [
        support(ctx, "left_side_usage"),
        support(ctx, "right_side_usage"),
      ],
    });
  },
});

registerIntelligenceRule({
  id: "attacking.half_space_specialist",
  category: "attacking",
  evaluate: (ctx) => {
    const v = readMetric(ctx, "half_space_usage");
    if (v == null) return null;
    const confidence = confidenceFromThreshold(v, HALF_SPACE_USAGE_HI, "above", CONFIDENCE_SPAN_DEFAULT);
    if (confidence <= 0) return null;
    return buildFinding({
      ruleId: "attacking.half_space_specialist",
      category: "attacking",
      title: "Half-space Oriented",
      description: "Uses inside channels heavily to break the last line.",
      confidence,
      supporting: [support(ctx, "half_space_usage")],
    });
  },
});

registerIntelligenceRule({
  id: "attacking.high_crossing_team",
  category: "attacking",
  evaluate: (ctx) => {
    const v = readMetric(ctx, "crossing_frequency");
    if (v == null) return null;
    const confidence = confidenceFromThreshold(v, CROSSING_FREQUENCY_HI, "above", CONFIDENCE_SPAN_TIGHT);
    if (confidence <= 0) return null;
    return buildFinding({
      ruleId: "attacking.high_crossing_team",
      category: "attacking",
      title: "High Crossing Team",
      description: "Attacks the box frequently via crosses from wide areas.",
      confidence,
      supporting: [
        support(ctx, "crossing_frequency"),
        support(ctx, "wing_attacks_pct"),
      ],
    });
  },
});

registerIntelligenceRule({
  id: "attacking.through_ball_oriented",
  category: "attacking",
  evaluate: (ctx) => {
    const v = readMetric(ctx, "through_ball_frequency");
    if (v == null) return null;
    const confidence = confidenceFromThreshold(v, THROUGH_BALL_FREQUENCY_HI, "above", CONFIDENCE_SPAN_TIGHT);
    if (confidence <= 0) return null;
    return buildFinding({
      ruleId: "attacking.through_ball_oriented",
      category: "attacking",
      title: "Through-ball Oriented",
      description: "Regularly attempts vertical passes in behind the defensive line.",
      confidence,
      supporting: [support(ctx, "through_ball_frequency")],
    });
  },
});

registerIntelligenceRule({
  id: "attacking.cut_back_oriented",
  category: "attacking",
  evaluate: (ctx) => {
    const v = readMetric(ctx, "cut_back_frequency");
    if (v == null) return null;
    const confidence = confidenceFromThreshold(v, CUT_BACK_FREQUENCY_HI, "above", CONFIDENCE_SPAN_TIGHT);
    if (confidence <= 0) return null;
    return buildFinding({
      ruleId: "attacking.cut_back_oriented",
      category: "attacking",
      title: "Cut-back Oriented",
      description: "Frequently pulls the ball back from the byline into dangerous zones.",
      confidence,
      supporting: [support(ctx, "cut_back_frequency")],
    });
  },
});
