// Defensive coaching insights.

import { registerInsight } from "../core/insight-registry";
import { InsightPriority } from "../core/insight-types";
import { blendConfidence, readMetric } from "./_utils";

registerInsight({
  id: "defensive.insight",
  title: "Defensive Coaching Insight",
  requiresFindings: ["defensive_style"],
  requiresMetrics: [
    "high_press_pct",
    "mid_block_pct",
    "low_block_pct",
    "pressing_intensity",
    "defensive_line_height",
    "defensive_aggression",
  ],
  evaluate: (ctx) => {
    const finding = ctx.getFinding("defensive_style");
    if (!finding) return null;

    const high = readMetric(ctx, "high_press_pct");
    const low = readMetric(ctx, "low_block_pct");
    const pressing = readMetric(ctx, "pressing_intensity");
    const line = readMetric(ctx, "defensive_line_height");

    let title = "Defensive setup looks coherent";
    let summary = finding.summary;
    let explanation = `Defence currently identified as "${finding.title}".`;
    let recommendation = "Maintain current defensive scheme.";
    let priority = InsightPriority.Low;

    if (high != null && high > 0.5 && pressing != null && pressing < 0.4) {
      title = "High press loses compactness after first trigger";
      summary = "Team presses high but without enough intensity to make it work.";
      explanation =
        "High-press share is dominant while pressing intensity is low, meaning the first line jumps and the rest of the team doesn't follow.";
      recommendation =
        "Choreograph the second-line trigger: when the striker jumps, the midfield line must step up together.";
      priority = InsightPriority.High;
    } else if (low != null && low > 0.5 && line != null && line > 45) {
      title = "Low block sits too high";
      summary = "Defends deep but leaves space in behind the back line.";
      explanation =
        "Low-block share is dominant but the defensive line height is not particularly deep, so gaps open in behind.";
      recommendation =
        "Drop the back line 5–7 metres deeper when the ball is in wide areas and keep the midfield tucked in.";
      priority = InsightPriority.Medium;
    } else if (high != null && high > 0.5 && line != null && line < 40) {
      title = "Press and defensive line are disconnected";
      summary = "Team presses high but the back line drops deep.";
      explanation =
        "High-press share is dominant while the average defensive line height is low, opening a large midfield gap.";
      recommendation =
        "Either commit to pushing the back line up during the press or drop the first line into a mid-block.";
      priority = InsightPriority.High;
    }

    const metricSignal =
      high != null && pressing != null && high > 0.5 && pressing < 0.4
        ? 80
        : high != null && line != null && high > 0.5 && line < 40
          ? 80
          : 45;

    const confidence = blendConfidence([finding.confidence, metricSignal]);

    return {
      id: "defensive.insight",
      title,
      summary,
      explanation,
      recommendation,
      priority,
      confidence,
      supportingFindings: ["defensive_style"],
      supportingMetrics: [
        "high_press_pct",
        "mid_block_pct",
        "low_block_pct",
        "pressing_intensity",
        "defensive_line_height",
        "defensive_aggression",
      ],
    };
  },
});
