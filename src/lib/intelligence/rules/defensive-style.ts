// Defensive Style — classifies the team's out-of-possession block.

import { registerIntelligence } from "../core/intelligence-registry";
import { distanceConfidence, fmtPct, readValue, toPct100 } from "./_utils";

const EVIDENCE = [
  "high_press_pct",
  "mid_block_pct",
  "low_block_pct",
  "pressing_intensity",
  "defensive_aggression",
  "defensive_line_height",
];

registerIntelligence({
  id: "defensive_style",
  title: "Defensive Style",
  description: "Classifies the team's defensive block and pressing height.",
  requires: EVIDENCE,
  evaluate: (ctx) => {
    const high = readValue(ctx, "high_press_pct");
    const mid = readValue(ctx, "mid_block_pct");
    const low = readValue(ctx, "low_block_pct");
    const pressing = readValue(ctx, "pressing_intensity");
    const line = readValue(ctx, "defensive_line_height");
    if (high == null && mid == null && low == null) return null;

    const cHigh = high != null ? distanceConfidence(high, 0.45, "above") : 0;
    const cMid = mid != null ? distanceConfidence(mid, 0.5, "above", 0.2) : 0;
    const cLow = low != null ? distanceConfidence(low, 0.45, "above") : 0;

    let title = "Balanced Defensive Block";
    let summary = "Alternates pressing heights depending on match context.";
    let confidence = 40;

    if (cHigh >= cMid && cHigh >= cLow && cHigh > 0.2) {
      title = "High-pressing Defence";
      summary = "Defends aggressively in the opposition half with a high block.";
      confidence = toPct100(cHigh);
    } else if (cLow >= cHigh && cLow >= cMid && cLow > 0.2) {
      title = "Deep Low Block";
      summary = "Sits deep and defends compactly around its own box.";
      confidence = toPct100(cLow);
    } else if (cMid > 0.2) {
      title = "Mid-block Defence";
      summary = "Sets up a mid-block and springs pressure in the middle third.";
      confidence = toPct100(cMid);
    }

    const details: string[] = [];
    if (high != null) details.push(`High-press share: ${fmtPct(high)}.`);
    if (mid != null) details.push(`Mid-block share: ${fmtPct(mid)}.`);
    if (low != null) details.push(`Low-block share: ${fmtPct(low)}.`);
    if (pressing != null) details.push(`Pressing intensity: ${pressing.toFixed(2)}.`);
    if (line != null) details.push(`Average defensive line height: ${line.toFixed(1)}.`);

    return {
      id: "defensive_style",
      title,
      category: "style",
      confidence,
      summary,
      details,
      evidence: EVIDENCE,
      meta: { cHigh, cMid, cLow },
    };
  },
});
