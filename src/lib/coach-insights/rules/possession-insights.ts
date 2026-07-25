// Possession coaching insights.

import { registerInsight } from "../core/insight-registry";
import { InsightPriority } from "../core/insight-types";
import { blendConfidence, readMetric } from "./_utils";

registerInsight({
  id: "possession.insight",
  title: "Possession Coaching Insight",
  requiresFindings: ["possession_style"],
  requiresMetrics: [
    "possession_pct",
    "passes_per_possession",
    "possession_retention",
    "long_possession_pct",
    "short_possession_pct",
  ],
  evaluate: (ctx) => {
    const finding = ctx.getFinding("possession_style");
    if (!finding) return null;

    const poss = readMetric(ctx, "possession_pct");
    const ppp = readMetric(ctx, "passes_per_possession");
    const retention = readMetric(ctx, "possession_retention");
    const longPct = readMetric(ctx, "long_possession_pct");

    let title = "Possession profile looks stable";
    let summary = finding.summary;
    let explanation = `Possession currently identified as "${finding.title}".`;
    let recommendation = "Maintain current possession approach.";
    let priority = InsightPriority.Low;

    if (poss != null && poss > 0.6 && retention != null && retention < 0.6) {
      title = "Sterile dominance risk";
      summary = "Team holds the ball but keeps losing it in dangerous zones.";
      explanation =
        "High possession share paired with low retention means the team cycles the ball but loses it in transition-prone areas.";
      recommendation =
        "Slow down possessions after the first progression and always keep a rest-defence triangle behind the ball.";
      priority = InsightPriority.High;
    } else if (poss != null && poss > 0.55 && longPct != null && longPct < 0.2) {
      title = "Possessions are too short";
      summary = "Team dominates the ball but rarely sustains long possessions.";
      explanation =
        "High possession share with a low long-possession share suggests early forcing of forward passes.";
      recommendation =
        "Encourage one more circulation before the forward pass to stretch the opposition block.";
      priority = InsightPriority.Medium;
    } else if (poss != null && poss < 0.4 && ppp != null && ppp < 3) {
      title = "Struggling to keep the ball";
      summary = "Very short possessions and limited passing chains.";
      explanation =
        "Low possession share combined with low passes per possession means the team is chained to reactive football.";
      recommendation =
        "Add a controlled outlet pass out of pressure and coach the striker to hold up and recycle instead of running in behind every touch.";
      priority = InsightPriority.High;
    }

    const metricSignal =
      poss != null && retention != null && poss > 0.6 && retention < 0.6
        ? 80
        : poss != null && poss < 0.4
          ? 70
          : 45;

    const confidence = blendConfidence([finding.confidence, metricSignal]);

    return {
      id: "possession.insight",
      title,
      summary,
      explanation,
      recommendation,
      priority,
      confidence,
      supportingFindings: ["possession_style"],
      supportingMetrics: [
        "possession_pct",
        "passes_per_possession",
        "possession_retention",
        "long_possession_pct",
        "short_possession_pct",
      ],
    };
  },
});
