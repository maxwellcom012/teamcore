// Attacking Style — classifies the team's chance-creation lanes.

import { registerIntelligence } from "../core/intelligence-registry";
import { distanceConfidence, fmtPct, readValue, toPct100 } from "./_utils";

const EVIDENCE = [
  "wing_attacks_pct",
  "central_attacks_pct",
  "half_space_usage",
  "crossing_frequency",
  "through_ball_frequency",
  "cut_back_frequency",
  "left_side_usage",
  "right_side_usage",
];

registerIntelligence({
  id: "attacking_style",
  title: "Attacking Style",
  description: "Classifies the team's preferred attacking channels.",
  requires: EVIDENCE,
  evaluate: (ctx) => {
    const wing = readValue(ctx, "wing_attacks_pct");
    const central = readValue(ctx, "central_attacks_pct");
    const half = readValue(ctx, "half_space_usage");
    const crosses = readValue(ctx, "crossing_frequency");
    const through = readValue(ctx, "through_ball_frequency");
    const left = readValue(ctx, "left_side_usage");
    const right = readValue(ctx, "right_side_usage");
    if (wing == null && central == null) return null;

    const cWing = wing != null ? distanceConfidence(wing, 0.55, "above") : 0;
    const cCentral = central != null ? distanceConfidence(central, 0.55, "above") : 0;
    const cHalf = half != null ? distanceConfidence(half, 0.28, "above") : 0;

    let title = "Balanced Attack";
    let summary = "Distributes attacks across wide and central channels.";
    let confidence = 40;

    if (cWing > cCentral && cWing > 0.2) {
      title = "Wide Attacking";
      summary = "Attacks primarily through the flanks with crosses and overlaps.";
      confidence = toPct100(cWing);
    } else if (cCentral > cWing && cCentral > 0.2) {
      title = "Central Attacking";
      summary = "Threatens through central combinations and through balls.";
      confidence = toPct100(cCentral);
    } else if (cHalf > 0.3) {
      title = "Half-space Attacking";
      summary = "Focuses attacks through the half-spaces between full-backs and centre-backs.";
      confidence = toPct100(cHalf);
    }

    const details: string[] = [];
    if (wing != null) details.push(`Wide attacks: ${fmtPct(wing)}.`);
    if (central != null) details.push(`Central attacks: ${fmtPct(central)}.`);
    if (half != null) details.push(`Half-space usage: ${fmtPct(half)}.`);
    if (crosses != null) details.push(`Crossing frequency: ${crosses.toFixed(2)}.`);
    if (through != null) details.push(`Through-ball frequency: ${through.toFixed(2)}.`);
    if (left != null && right != null) {
      const gap = left - right;
      if (Math.abs(gap) >= 0.15) {
        details.push(`Side bias: ${gap > 0 ? "left" : "right"}-heavy build.`);
      }
    }

    return {
      id: "attacking_style",
      title,
      category: "style",
      confidence,
      summary,
      details,
      evidence: EVIDENCE,
      meta: { cWing, cCentral, cHalf },
    };
  },
});
