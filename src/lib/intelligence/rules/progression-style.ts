// Progression Style — classifies how the team moves the ball upfield.

import { registerIntelligence } from "../core/intelligence-registry";
import { combineConfidences, distanceConfidence, readValue, toPct100 } from "./_utils";

const EVIDENCE = [
  "verticality_index",
  "directness_index",
  "progressive_pass_ratio",
  "progressive_carry_ratio",
  "ball_progression_balance",
];

registerIntelligence({
  id: "progression_style",
  title: "Progression Style",
  description: "Classifies how the team advances the ball into the final third.",
  requires: EVIDENCE,
  evaluate: (ctx) => {
    const vert = readValue(ctx, "verticality_index");
    const direct = readValue(ctx, "directness_index");
    const passRatio = readValue(ctx, "progressive_pass_ratio");
    const carryRatio = readValue(ctx, "progressive_carry_ratio");
    if (vert == null && direct == null && passRatio == null) return null;

    const cVert = combineConfidences([
      vert != null ? distanceConfidence(vert, 0.55, "above") : 0,
      direct != null ? distanceConfidence(direct, 0.6, "above") : 0,
    ]);
    const cLat = combineConfidences([
      vert != null ? distanceConfidence(vert, 0.35, "below") : 0,
      direct != null ? distanceConfidence(direct, 0.35, "below") : 0,
    ]);
    const cCarry = carryRatio != null ? distanceConfidence(carryRatio, 0.12, "above") : 0;

    let title = "Balanced Progression";
    let summary = "Blends vertical passes with lateral circulation to progress the ball.";
    let confidence = 40;

    if (cVert > cLat && cVert > 0.2) {
      title = "Vertical Progression";
      summary = "Progresses the ball with vertical, forward-facing passes.";
      confidence = toPct100(cVert);
    } else if (cLat > cVert && cLat > 0.2) {
      title = "Lateral Circulation";
      summary = "Prefers lateral circulation over vertical passing.";
      confidence = toPct100(cLat);
    }

    const details: string[] = [];
    if (vert != null) details.push(`Verticality index: ${vert.toFixed(2)}.`);
    if (direct != null) details.push(`Directness index: ${direct.toFixed(2)}.`);
    if (passRatio != null)
      details.push(`Progressive pass ratio: ${(passRatio * 100).toFixed(1)}%.`);
    if (carryRatio != null) {
      details.push(
        cCarry > 0.2
          ? `Notable ball-carrying threat (${(carryRatio * 100).toFixed(1)}%).`
          : `Progressive carry ratio: ${(carryRatio * 100).toFixed(1)}%.`,
      );
    }

    return {
      id: "progression_style",
      title,
      category: "style",
      confidence,
      summary,
      details,
      evidence: EVIDENCE,
      meta: { cVert, cLat, cCarry },
    };
  },
});
