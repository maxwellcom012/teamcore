// Defensive Identity rules.

import { registerIntelligenceRule } from "../core/intelligence-registry";
import {
  HIGH_PRESS_PCT_HI,
  MID_BLOCK_PCT_HI,
  LOW_BLOCK_PCT_HI,
  DEFENSIVE_AGGRESSION_HI,
  DEFENSIVE_LINE_HEIGHT_HI,
  DEFENSIVE_LINE_HEIGHT_LO,
  CONFIDENCE_SPAN_DEFAULT,
} from "../helpers/thresholds";
import { confidenceFromThreshold } from "../helpers/confidence";
import { anyHeuristic, buildFinding, readMetric, support } from "../helpers/scoring";

registerIntelligenceRule({
  id: "defensive.high_block",
  category: "defensive",
  evaluate: (ctx) => {
    const v = readMetric(ctx, "high_press_pct");
    if (v == null) return null;
    const confidence = confidenceFromThreshold(v, HIGH_PRESS_PCT_HI, "above");
    if (confidence <= 0) return null;
    return buildFinding({
      ruleId: "defensive.high_block",
      category: "defensive",
      title: "High Block Team",
      description: "Defends predominantly in the opponent half.",
      confidence,
      supporting: [
        support(ctx, "high_press_pct"),
        support(ctx, "average_defensive_line_height"),
      ],
      heuristic: anyHeuristic(ctx, ["average_defensive_line_height"]),
    });
  },
});

registerIntelligenceRule({
  id: "defensive.medium_block",
  category: "defensive",
  evaluate: (ctx) => {
    const v = readMetric(ctx, "mid_block_pct");
    if (v == null) return null;
    const confidence = confidenceFromThreshold(v, MID_BLOCK_PCT_HI, "above");
    if (confidence <= 0) return null;
    return buildFinding({
      ruleId: "defensive.medium_block",
      category: "defensive",
      title: "Medium Block",
      description: "Defends around the halfway line, waiting to engage.",
      confidence,
      supporting: [support(ctx, "mid_block_pct")],
    });
  },
});

registerIntelligenceRule({
  id: "defensive.low_block",
  category: "defensive",
  evaluate: (ctx) => {
    const v = readMetric(ctx, "low_block_pct");
    if (v == null) return null;
    const confidence = confidenceFromThreshold(v, LOW_BLOCK_PCT_HI, "above");
    if (confidence <= 0) return null;
    return buildFinding({
      ruleId: "defensive.low_block",
      category: "defensive",
      title: "Low Block",
      description: "Sits deep and defends around own penalty area.",
      confidence,
      supporting: [
        support(ctx, "low_block_pct"),
        support(ctx, "average_defensive_line_height"),
      ],
      heuristic: anyHeuristic(ctx, ["average_defensive_line_height"]),
    });
  },
});

registerIntelligenceRule({
  id: "defensive.aggressive_style",
  category: "defensive",
  evaluate: (ctx) => {
    const v = readMetric(ctx, "defensive_aggression");
    if (v == null) return null;
    const confidence = confidenceFromThreshold(v, DEFENSIVE_AGGRESSION_HI, "above");
    if (confidence <= 0) return null;
    return buildFinding({
      ruleId: "defensive.aggressive_style",
      category: "defensive",
      title: "Aggressive Defensive Style",
      description: "Engages duels early and defends on the front foot.",
      confidence,
      supporting: [
        support(ctx, "defensive_aggression"),
        support(ctx, "tackle_success_rate"),
      ],
    });
  },
});

registerIntelligenceRule({
  id: "defensive.high_defensive_line",
  category: "defensive",
  evaluate: (ctx) => {
    const v = readMetric(ctx, "average_defensive_line_height");
    if (v == null) return null;
    const confidence = confidenceFromThreshold(v, DEFENSIVE_LINE_HEIGHT_HI, "above", CONFIDENCE_SPAN_DEFAULT * 50);
    if (confidence <= 0) return null;
    return buildFinding({
      ruleId: "defensive.high_defensive_line",
      category: "defensive",
      title: "High Defensive Line",
      description: "Back line pushes into the opponent half to compress the pitch.",
      confidence,
      supporting: [support(ctx, "average_defensive_line_height")],
      heuristic: true,
    });
  },
});

registerIntelligenceRule({
  id: "defensive.deep_defensive_line",
  category: "defensive",
  evaluate: (ctx) => {
    const v = readMetric(ctx, "average_defensive_line_height");
    if (v == null) return null;
    const confidence = confidenceFromThreshold(v, DEFENSIVE_LINE_HEIGHT_LO, "below", CONFIDENCE_SPAN_DEFAULT * 50);
    if (confidence <= 0) return null;
    return buildFinding({
      ruleId: "defensive.deep_defensive_line",
      category: "defensive",
      title: "Deep Defensive Line",
      description: "Back line stays deep, prioritising space behind protection.",
      confidence,
      supporting: [support(ctx, "average_defensive_line_height")],
      heuristic: true,
    });
  },
});
