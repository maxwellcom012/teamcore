// Possession Style — interprets how a team keeps the ball.

import { registerIntelligence } from "../core/intelligence-registry";
import { combineConfidences, distanceConfidence, fmtPct, readValue, toPct100 } from "./_utils";

const EVIDENCE = [
  "possession_pct",
  "passes_per_possession",
  "possession_retention",
  "long_possession_pct",
  "short_possession_pct",
];

registerIntelligence({
  id: "possession_style",
  title: "Possession Style",
  description: "Classifies how the team keeps and cycles the ball.",
  requires: EVIDENCE,
  evaluate: (ctx) => {
    const poss = readValue(ctx, "possession_pct");
    const ppp = readValue(ctx, "passes_per_possession");
    const retention = readValue(ctx, "possession_retention");
    const longPct = readValue(ctx, "long_possession_pct");
    if (poss == null && ppp == null) return null;

    // Dominant possession
    const cHi = combineConfidences([
      poss != null ? distanceConfidence(poss, 0.58, "above") : 0,
      ppp != null ? distanceConfidence(ppp, 5.5, "above", 3) : 0,
    ]);
    // Low-block / limited possession
    const cLo = combineConfidences([
      poss != null ? distanceConfidence(poss, 0.42, "below") : 0,
      ppp != null ? distanceConfidence(ppp, 2.8, "below", 2) : 0,
    ]);

    let title = "Balanced Possession";
    let summary = "Shares possession roughly evenly; no dominant possession identity.";
    let confidence = 40; // baseline when neither extreme fires
    const details: string[] = [];

    if (cHi >= cLo && cHi > 0.2) {
      title = "Dominant Possession";
      summary = "Team dominates the ball and cycles through long possession spells.";
      confidence = toPct100(cHi);
    } else if (cLo > cHi && cLo > 0.2) {
      title = "Low Possession";
      summary = "Team concedes the ball and plays with short possession spells.";
      confidence = toPct100(cLo);
    }

    if (poss != null) details.push(`Ball possession: ${fmtPct(poss)}.`);
    if (ppp != null) details.push(`Passes per possession: ${ppp.toFixed(1)}.`);
    if (retention != null) details.push(`Possession retention: ${fmtPct(retention)}.`);
    if (longPct != null) details.push(`Long possession share: ${fmtPct(longPct)}.`);

    return {
      id: "possession_style",
      title,
      category: "style",
      confidence,
      summary,
      details,
      evidence: EVIDENCE,
      meta: { poss, ppp, cHi, cLo },
    };
  },
});
