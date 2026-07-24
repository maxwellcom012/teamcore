// Build-up Identity rules.

import { registerIntelligenceRule } from "../core/intelligence-registry";
import {
  SHORT_BUILD_UP_PCT_HI,
  DIRECT_BUILD_UP_PCT_HI,
  MIXED_BUILD_UP_PCT_HI,
  CENTRAL_BUILD_UP_PCT_HI,
  WIDE_BUILD_UP_PCT_HI,
  DEFENSIVE_THIRD_EXIT_RATE_HI,
  DEFENSIVE_THIRD_EXIT_RATE_LO,
  GOALKEEPER_INVOLVEMENT_HI,
  CONFIDENCE_SPAN_DEFAULT,
  CONFIDENCE_SPAN_WIDE,
} from "../helpers/thresholds";
import { confidenceFromThreshold } from "../helpers/confidence";
import { buildFinding, combine, readMetric, support } from "../helpers/scoring";

registerIntelligenceRule({
  id: "build_up.short_build_up",
  category: "build_up",
  evaluate: (ctx) => {
    const v = readMetric(ctx, "short_build_up_pct");
    if (v == null) return null;
    const c1 = confidenceFromThreshold(v, SHORT_BUILD_UP_PCT_HI, "above");
    const gk = readMetric(ctx, "average_goalkeeper_involvement");
    const c2 = gk != null ? confidenceFromThreshold(gk, GOALKEEPER_INVOLVEMENT_HI, "above", CONFIDENCE_SPAN_WIDE) : c1;
    const confidence = combine([c1, c2]);
    if (confidence <= 0) return null;
    return buildFinding({
      ruleId: "build_up.short_build_up",
      category: "build_up",
      title: "Short Build-up",
      description: "Plays out from the back through short combinations.",
      confidence,
      supporting: [
        support(ctx, "short_build_up_pct"),
        support(ctx, "average_goalkeeper_involvement"),
      ],
    });
  },
});

registerIntelligenceRule({
  id: "build_up.direct_build_up",
  category: "build_up",
  evaluate: (ctx) => {
    const v = readMetric(ctx, "direct_build_up_pct");
    if (v == null) return null;
    const confidence = confidenceFromThreshold(v, DIRECT_BUILD_UP_PCT_HI, "above");
    if (confidence <= 0) return null;
    return buildFinding({
      ruleId: "build_up.direct_build_up",
      category: "build_up",
      title: "Direct Build-up",
      description: "Bypasses midfield lines with long or vertical first passes.",
      confidence,
      supporting: [
        support(ctx, "direct_build_up_pct"),
        support(ctx, "build_up_directness"),
      ],
    });
  },
});

registerIntelligenceRule({
  id: "build_up.mixed_build_up",
  category: "build_up",
  evaluate: (ctx) => {
    const v = readMetric(ctx, "mixed_build_up_pct");
    if (v == null) return null;
    const confidence = confidenceFromThreshold(v, MIXED_BUILD_UP_PCT_HI, "above", CONFIDENCE_SPAN_WIDE);
    if (confidence <= 0) return null;
    return buildFinding({
      ruleId: "build_up.mixed_build_up",
      category: "build_up",
      title: "Balanced Build-up",
      description: "Mixes short and direct build-up depending on pressure.",
      confidence,
      supporting: [support(ctx, "mixed_build_up_pct")],
    });
  },
});

registerIntelligenceRule({
  id: "build_up.central_build_up",
  category: "build_up",
  evaluate: (ctx) => {
    const v = readMetric(ctx, "central_build_up_pct");
    if (v == null) return null;
    const confidence = confidenceFromThreshold(v, CENTRAL_BUILD_UP_PCT_HI, "above");
    if (confidence <= 0) return null;
    return buildFinding({
      ruleId: "build_up.central_build_up",
      category: "build_up",
      title: "Central Build-up",
      description: "Progresses through central channels rather than the flanks.",
      confidence,
      supporting: [support(ctx, "central_build_up_pct")],
    });
  },
});

registerIntelligenceRule({
  id: "build_up.wide_build_up",
  category: "build_up",
  evaluate: (ctx) => {
    const v = readMetric(ctx, "wide_build_up_pct");
    if (v == null) return null;
    const confidence = confidenceFromThreshold(v, WIDE_BUILD_UP_PCT_HI, "above");
    if (confidence <= 0) return null;
    return buildFinding({
      ruleId: "build_up.wide_build_up",
      category: "build_up",
      title: "Wide Build-up",
      description: "Exits pressure via the flanks and full-back channels.",
      confidence,
      supporting: [support(ctx, "wide_build_up_pct")],
    });
  },
});

registerIntelligenceRule({
  id: "build_up.strong_defensive_third_exit",
  category: "build_up",
  evaluate: (ctx) => {
    const v = readMetric(ctx, "defensive_third_exit_rate");
    if (v == null) return null;
    const confidence = confidenceFromThreshold(v, DEFENSIVE_THIRD_EXIT_RATE_HI, "above");
    if (confidence <= 0) return null;
    return buildFinding({
      ruleId: "build_up.strong_defensive_third_exit",
      category: "build_up",
      title: "Efficient Defensive Third Exit",
      description: "Consistently escapes own third with the ball.",
      confidence,
      supporting: [support(ctx, "defensive_third_exit_rate")],
    });
  },
});

registerIntelligenceRule({
  id: "build_up.struggles_playing_out",
  category: "build_up",
  evaluate: (ctx) => {
    const v = readMetric(ctx, "defensive_third_exit_rate");
    if (v == null) return null;
    const confidence = confidenceFromThreshold(v, DEFENSIVE_THIRD_EXIT_RATE_LO, "below", CONFIDENCE_SPAN_DEFAULT);
    if (confidence <= 0) return null;
    return buildFinding({
      ruleId: "build_up.struggles_playing_out",
      category: "build_up",
      title: "Struggles Playing Out",
      description: "Frequently fails to progress cleanly out of the defensive third.",
      confidence,
      supporting: [
        support(ctx, "defensive_third_exit_rate", `< ${DEFENSIVE_THIRD_EXIT_RATE_LO}`),
        support(ctx, "build_up_failures"),
      ],
    });
  },
});
