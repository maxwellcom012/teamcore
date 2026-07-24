// Transition Identity rules.

import { registerIntelligenceRule } from "../core/intelligence-registry";
import {
  FAST_TRANSITION_PCT_HI,
  SLOW_TRANSITION_PCT_HI,
  COUNTER_ATTACK_FREQUENCY_HI,
  TRANSITION_DIRECTNESS_HI,
  CONFIDENCE_SPAN_DEFAULT,
  CONFIDENCE_SPAN_TIGHT,
} from "../helpers/thresholds";
import { confidenceFromThreshold } from "../helpers/confidence";
import { buildFinding, combine, readMetric, support } from "../helpers/scoring";

registerIntelligenceRule({
  id: "transition.counter_attacking",
  category: "transition",
  evaluate: (ctx) => {
    const freq = readMetric(ctx, "counter_attack_frequency");
    const fast = readMetric(ctx, "fast_transition_pct");
    if (freq == null && fast == null) return null;
    const c1 = freq != null ? confidenceFromThreshold(freq, COUNTER_ATTACK_FREQUENCY_HI, "above", CONFIDENCE_SPAN_TIGHT) : 0;
    const c2 = fast != null ? confidenceFromThreshold(fast, FAST_TRANSITION_PCT_HI, "above", CONFIDENCE_SPAN_DEFAULT) : 0;
    const confidence = combine([c1, c2].filter((v) => v > 0));
    if (confidence <= 0) return null;
    return buildFinding({
      ruleId: "transition.counter_attacking",
      category: "transition",
      title: "Counter Attacking Team",
      description: "Punishes turnovers with fast, direct attacking transitions.",
      confidence,
      supporting: [
        support(ctx, "counter_attack_frequency"),
        support(ctx, "fast_transition_pct"),
        support(ctx, "attacking_transitions"),
      ],
    });
  },
});

registerIntelligenceRule({
  id: "transition.fast_transition_style",
  category: "transition",
  evaluate: (ctx) => {
    const v = readMetric(ctx, "fast_transition_pct");
    if (v == null) return null;
    const confidence = confidenceFromThreshold(v, FAST_TRANSITION_PCT_HI, "above");
    if (confidence <= 0) return null;
    return buildFinding({
      ruleId: "transition.fast_transition_style",
      category: "transition",
      title: "Fast Transition Style",
      description: "Majority of transitions are resolved quickly.",
      confidence,
      supporting: [support(ctx, "fast_transition_pct")],
    });
  },
});

registerIntelligenceRule({
  id: "transition.slow_transition_style",
  category: "transition",
  evaluate: (ctx) => {
    const v = readMetric(ctx, "slow_transition_pct");
    if (v == null) return null;
    const confidence = confidenceFromThreshold(v, SLOW_TRANSITION_PCT_HI, "above");
    if (confidence <= 0) return null;
    return buildFinding({
      ruleId: "transition.slow_transition_style",
      category: "transition",
      title: "Controlled Transitions",
      description: "Prefers to consolidate possession after regains rather than break.",
      confidence,
      supporting: [support(ctx, "slow_transition_pct")],
    });
  },
});

registerIntelligenceRule({
  id: "transition.direct_transitions",
  category: "transition",
  evaluate: (ctx) => {
    const v = readMetric(ctx, "transition_directness");
    if (v == null) return null;
    const confidence = confidenceFromThreshold(v, TRANSITION_DIRECTNESS_HI, "above");
    if (confidence <= 0) return null;
    return buildFinding({
      ruleId: "transition.direct_transitions",
      category: "transition",
      title: "Direct Transitions",
      description: "Transitional play is highly vertical toward goal.",
      confidence,
      supporting: [support(ctx, "transition_directness")],
    });
  },
});
