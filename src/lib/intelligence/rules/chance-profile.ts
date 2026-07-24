// Chance Creation Identity rules.

import { registerIntelligenceRule } from "../core/intelligence-registry";
import {
  CROSS_CHANCES_HI,
  COMBINATION_CHANCES_HI,
  THROUGH_BALL_CHANCES_HI,
  COUNTER_ATTACK_CHANCES_HI,
  SET_PIECE_CHANCES_HI,
} from "../helpers/thresholds";
import { confidenceFromThreshold } from "../helpers/confidence";
import { buildFinding, readMetric, support } from "../helpers/scoring";

interface Spec {
  id: string;
  metric: string;
  threshold: number;
  title: string;
  description: string;
}

const SPECS: Spec[] = [
  {
    id: "chance_creation.cross_based",
    metric: "cross_created_chances",
    threshold: CROSS_CHANCES_HI,
    title: "Cross-based Chance Profile",
    description: "Most chances originate from crosses into the box.",
  },
  {
    id: "chance_creation.combination_based",
    metric: "combination_chances",
    threshold: COMBINATION_CHANCES_HI,
    title: "Combination-based Chance Profile",
    description: "Most chances arise from short-passing combinations near the box.",
  },
  {
    id: "chance_creation.through_ball_based",
    metric: "through_ball_chances",
    threshold: THROUGH_BALL_CHANCES_HI,
    title: "Through-ball Chance Profile",
    description: "Chances are frequently created via balls in behind the line.",
  },
  {
    id: "chance_creation.counter_attack_based",
    metric: "counter_attack_chances",
    threshold: COUNTER_ATTACK_CHANCES_HI,
    title: "Counter-attack Chance Profile",
    description: "A large share of chances come from fast transitions.",
  },
  {
    id: "chance_creation.set_piece_based",
    metric: "set_piece_chances",
    threshold: SET_PIECE_CHANCES_HI,
    title: "Set-piece Chance Profile",
    description: "Set pieces produce a meaningful share of chances.",
  },
];

for (const spec of SPECS) {
  registerIntelligenceRule({
    id: spec.id,
    category: "chance_creation",
    evaluate: (ctx) => {
      const v = readMetric(ctx, spec.metric);
      if (v == null) return null;
      const confidence = confidenceFromThreshold(v, spec.threshold, "above");
      if (confidence <= 0) return null;
      return buildFinding({
        ruleId: spec.id,
        category: "chance_creation",
        title: spec.title,
        description: spec.description,
        confidence,
        supporting: [support(ctx, spec.metric)],
      });
    },
  });
}
