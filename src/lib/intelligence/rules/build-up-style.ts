// Build-up Style — classifies how a team plays out of its own third.

import { registerIntelligence } from "../core/intelligence-registry";
import { combineConfidences, distanceConfidence, fmtPct, readValue, toPct100 } from "./_utils";

const EVIDENCE = [
  "short_build_up_pct",
  "direct_build_up_pct",
  "mixed_build_up_pct",
  "central_build_up_pct",
  "wide_build_up_pct",
  "defensive_third_exit_rate",
  "average_goalkeeper_involvement",
];

registerIntelligence({
  id: "build_up_style",
  title: "Build-up Style",
  description: "Classifies the team's preferred build-up pattern.",
  requires: EVIDENCE,
  evaluate: (ctx) => {
    const shortPct = readValue(ctx, "short_build_up_pct");
    const directPct = readValue(ctx, "direct_build_up_pct");
    const mixedPct = readValue(ctx, "mixed_build_up_pct");
    const centralPct = readValue(ctx, "central_build_up_pct");
    const widePct = readValue(ctx, "wide_build_up_pct");
    const exitRate = readValue(ctx, "defensive_third_exit_rate");
    const gk = readValue(ctx, "average_goalkeeper_involvement");
    if (shortPct == null && directPct == null && mixedPct == null) return null;

    const cShort = combineConfidences([
      shortPct != null ? distanceConfidence(shortPct, 0.55, "above") : 0,
      gk != null ? distanceConfidence(gk, 4.5, "above", 3) : 0,
    ]);
    const cDirect = directPct != null ? distanceConfidence(directPct, 0.45, "above") : 0;
    const cMixed = mixedPct != null ? distanceConfidence(mixedPct, 0.5, "above", 0.25) : 0;

    let title = "Mixed Build-up";
    let summary = "Alternates between short combinations and direct passes.";
    let confidence = toPct100(cMixed || 0.4);

    if (cShort > cDirect && cShort > cMixed) {
      title = "Patient Positional Build-up";
      summary = "Plays out from the back through short, structured combinations.";
      confidence = toPct100(cShort);
    } else if (cDirect > cShort && cDirect > cMixed) {
      title = "Direct Build-up";
      summary = "Bypasses midfield lines with vertical or long first passes.";
      confidence = toPct100(cDirect);
    }

    const details: string[] = [];
    if (shortPct != null) details.push(`Short build-up share: ${fmtPct(shortPct)}.`);
    if (directPct != null) details.push(`Direct build-up share: ${fmtPct(directPct)}.`);
    if (centralPct != null && widePct != null) {
      const lane = centralPct > widePct ? "central channels" : "wide channels";
      details.push(`Progresses primarily through ${lane}.`);
    }
    if (exitRate != null) details.push(`Defensive-third exit rate: ${fmtPct(exitRate)}.`);
    if (gk != null) details.push(`Goalkeeper involvement per match: ${gk.toFixed(1)}.`);

    return {
      id: "build_up_style",
      title,
      category: "style",
      confidence,
      summary,
      details,
      evidence: EVIDENCE,
      meta: { cShort, cDirect, cMixed },
    };
  },
});
