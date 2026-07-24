// Build-up coaching insights.
//
// Interprets the `build_up_style` intelligence finding plus supporting
// build-up metrics. Never computes new statistics.

import { registerInsight } from "../core/insight-registry";
import { InsightPriority } from "../core/insight-types";
import { blendConfidence, priorityFromConfidence, readMetric } from "./_utils";

registerInsight({
  id: "build_up.insight",
  title: "Build-up Coaching Insight",
  requiresFindings: ["build_up_style"],
  requiresMetrics: [
    "short_build_up_pct",
    "direct_build_up_pct",
    "central_build_up_pct",
    "wide_build_up_pct",
    "defensive_third_exit_rate",
  ],
  evaluate: (ctx) => {
    const finding = ctx.getFinding("build_up_style");
    if (!finding) return null;

    const central = readMetric(ctx, "central_build_up_pct");
    const wide = readMetric(ctx, "wide_build_up_pct");
    const exit = readMetric(ctx, "defensive_third_exit_rate");
    const short = readMetric(ctx, "short_build_up_pct");
    const direct = readMetric(ctx, "direct_build_up_pct");

    let title = "Maintain current build-up approach";
    let summary = finding.summary;
    let explanation = `Build-up currently identified as "${finding.title}".`;
    let recommendation = "Keep current build-up patterns; no adjustment needed.";
    let priority = InsightPriority.Low;

    if (exit != null && exit < 0.4) {
      title = "Struggling to exit the defensive third";
      summary = "Build-up is frequently disrupted before leaving own third.";
      explanation =
        "The team's defensive-third exit rate is low, which means possessions are being lost before progression begins.";
      recommendation =
        "Add an extra passing option in the first line and use the goalkeeper as a build-up outlet under pressure.";
      priority = InsightPriority.High;
    } else if (
      central != null &&
      wide != null &&
      central > wide + 0.2 &&
      exit != null &&
      exit < 0.55
    ) {
      title = "Increase width during build-up";
      summary = "Build-up is compressed into central channels and losing progression.";
      explanation =
        "Central build-up share is dominant while defensive-third exit rate is modest, suggesting the opposition can crowd the middle.";
      recommendation =
        "Drop a full-back or invert a winger to create a wider first-line option and stretch the opposition press.";
      priority = InsightPriority.Medium;
    } else if (short != null && direct != null && short > 0.6 && exit != null && exit < 0.5) {
      title = "Short build-up becoming predictable";
      summary = "Short build-up dominates but progression is stalling.";
      explanation =
        "Very high share of short build-ups combined with a modest exit rate indicates opponents anticipate the pattern.";
      recommendation =
        "Mix in occasional direct passes over the first press line to keep the opposition honest.";
      priority = InsightPriority.Medium;
    }

    const findingConf = finding.confidence;
    const metricSignal =
      exit != null && exit < 0.4 ? 90
      : exit != null && exit < 0.55 ? 60
      : 40;

    const confidence = blendConfidence([findingConf, metricSignal]);

    return {
      id: "build_up.insight",
      title,
      summary,
      explanation,
      recommendation,
      priority: confidence >= 70 ? InsightPriority.High : priority ?? priorityFromConfidence(confidence),
      confidence,
      supportingFindings: ["build_up_style"],
      supportingMetrics: [
        "short_build_up_pct",
        "direct_build_up_pct",
        "central_build_up_pct",
        "wide_build_up_pct",
        "defensive_third_exit_rate",
      ],
    };
  },
});
