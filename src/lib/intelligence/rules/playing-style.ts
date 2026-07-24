// Team Identity — synthesis rules that describe the team as a whole.
// These rules read multiple metrics that together imply a broad identity:
// verticality, directness, field tilt, territorial dominance.

import { registerIntelligenceRule } from "../core/intelligence-registry";
import {
  VERTICALITY_INDEX_HI,
  VERTICALITY_INDEX_LO,
  DIRECTNESS_INDEX_HI,
  DIRECTNESS_INDEX_LO,
  PROGRESSIVE_PASS_RATIO_HI,
  PROGRESSIVE_CARRY_RATIO_HI,
  FIELD_TILT_HI,
  FIELD_TILT_LO,
  CONFIDENCE_SPAN_DEFAULT,
  CONFIDENCE_SPAN_WIDE,
} from "../helpers/thresholds";
import { confidenceFromThreshold } from "../helpers/confidence";
import { buildFinding, combine, readMetric, support } from "../helpers/scoring";

registerIntelligenceRule({
  id: "team_identity.direct_team",
  category: "team_identity",
  priority: 5,
  evaluate: (ctx) => {
    const direct = readMetric(ctx, "directness_index") ?? readMetric(ctx, "directness_rating");
    const vertical = readMetric(ctx, "verticality_index");
    if (direct == null && vertical == null) return null;
    const c1 = direct != null ? confidenceFromThreshold(direct, DIRECTNESS_INDEX_HI, "above") : 0;
    const c2 = vertical != null ? confidenceFromThreshold(vertical, VERTICALITY_INDEX_HI, "above") : 0;
    const confidence = combine([c1, c2].filter((v) => v > 0));
    if (confidence <= 0) return null;
    return buildFinding({
      ruleId: "team_identity.direct_team",
      category: "team_identity",
      title: "Direct Team",
      description: "Moves the ball forward quickly with minimal lateral circulation.",
      confidence,
      supporting: [
        support(ctx, "directness_index"),
        support(ctx, "directness_rating"),
        support(ctx, "verticality_index"),
      ],
    });
  },
});

registerIntelligenceRule({
  id: "team_identity.controlled_team",
  category: "team_identity",
  priority: 6,
  evaluate: (ctx) => {
    const direct = readMetric(ctx, "directness_index") ?? readMetric(ctx, "directness_rating");
    const vertical = readMetric(ctx, "verticality_index");
    if (direct == null && vertical == null) return null;
    const c1 = direct != null ? confidenceFromThreshold(direct, DIRECTNESS_INDEX_LO, "below") : 0;
    const c2 = vertical != null ? confidenceFromThreshold(vertical, VERTICALITY_INDEX_LO, "below") : 0;
    const confidence = combine([c1, c2].filter((v) => v > 0));
    if (confidence <= 0) return null;
    return buildFinding({
      ruleId: "team_identity.controlled_team",
      category: "team_identity",
      title: "Controlled Team",
      description: "Prefers lateral circulation and patient build-up over direct play.",
      confidence,
      supporting: [
        support(ctx, "directness_index"),
        support(ctx, "verticality_index"),
      ],
    });
  },
});

registerIntelligenceRule({
  id: "team_identity.vertical_progression",
  category: "team_identity",
  evaluate: (ctx) => {
    const vertical = readMetric(ctx, "verticality_index");
    const rate = readMetric(ctx, "vertical_progression_rate");
    if (vertical == null && rate == null) return null;
    const c1 = vertical != null ? confidenceFromThreshold(vertical, VERTICALITY_INDEX_HI, "above") : 0;
    const c2 = rate != null ? confidenceFromThreshold(rate, PROGRESSIVE_PASS_RATIO_HI, "above", CONFIDENCE_SPAN_WIDE) : 0;
    const confidence = combine([c1, c2].filter((v) => v > 0));
    if (confidence <= 0) return null;
    return buildFinding({
      ruleId: "team_identity.vertical_progression",
      category: "team_identity",
      title: "Vertical Progression",
      description: "Progresses the ball via vertical passing lanes.",
      confidence,
      supporting: [
        support(ctx, "verticality_index"),
        support(ctx, "vertical_progression_rate"),
        support(ctx, "progressive_pass_ratio"),
      ],
    });
  },
});

registerIntelligenceRule({
  id: "team_identity.carrying_progression",
  category: "team_identity",
  evaluate: (ctx) => {
    const v = readMetric(ctx, "progressive_carry_ratio");
    if (v == null) return null;
    const confidence = confidenceFromThreshold(v, PROGRESSIVE_CARRY_RATIO_HI, "above", CONFIDENCE_SPAN_DEFAULT);
    if (confidence <= 0) return null;
    return buildFinding({
      ruleId: "team_identity.carrying_progression",
      category: "team_identity",
      title: "Carrying-based Progression",
      description: "Advances the ball frequently through individual carries.",
      confidence,
      supporting: [
        support(ctx, "progressive_carry_ratio"),
        support(ctx, "progressive_carries"),
      ],
    });
  },
});

registerIntelligenceRule({
  id: "team_identity.territorial_dominance",
  category: "team_identity",
  evaluate: (ctx) => {
    const tilt = readMetric(ctx, "field_tilt");
    if (tilt == null) return null;
    const confidence = confidenceFromThreshold(tilt, FIELD_TILT_HI, "above");
    if (confidence <= 0) return null;
    return buildFinding({
      ruleId: "team_identity.territorial_dominance",
      category: "team_identity",
      title: "Territorial Dominance",
      description: "Pins opponents deep and plays predominantly in their half.",
      confidence,
      supporting: [
        support(ctx, "field_tilt"),
        support(ctx, "opponent_half_possession_pct"),
      ],
    });
  },
});

registerIntelligenceRule({
  id: "team_identity.territorial_disadvantage",
  category: "team_identity",
  evaluate: (ctx) => {
    const tilt = readMetric(ctx, "field_tilt");
    if (tilt == null) return null;
    const confidence = confidenceFromThreshold(tilt, FIELD_TILT_LO, "below");
    if (confidence <= 0) return null;
    return buildFinding({
      ruleId: "team_identity.territorial_disadvantage",
      category: "team_identity",
      title: "Territorial Disadvantage",
      description: "Play skews toward own half; struggling to establish territory.",
      confidence,
      supporting: [support(ctx, "field_tilt")],
    });
  },
});
