// Attacking coaching insights.

import { registerInsight } from "../core/insight-registry";
import { InsightPriority } from "../core/insight-types";
import { blendConfidence, readMetric } from "./_utils";

registerInsight({
  id: "attacking.insight",
  title: "Attacking Coaching Insight",
  requiresFindings: ["attacking_style"],
  requiresMetrics: [
    "wing_attacks_pct",
    "central_attacks_pct",
    "half_space_usage",
    "crossing_frequency",
    "through_ball_frequency",
    "left_side_usage",
    "right_side_usage",
  ],
  evaluate: (ctx) => {
    const finding = ctx.getFinding("attacking_style");
    if (!finding) return null;

    const wing = readMetric(ctx, "wing_attacks_pct");
    const central = readMetric(ctx, "central_attacks_pct");
    const half = readMetric(ctx, "half_space_usage");
    const crosses = readMetric(ctx, "crossing_frequency");
    const through = readMetric(ctx, "through_ball_frequency");
    const left = readMetric(ctx, "left_side_usage");
    const right = readMetric(ctx, "right_side_usage");

    let title = "Attacking profile looks balanced";
    let summary = finding.summary;
    let explanation = `Attack currently identified as "${finding.title}".`;
    let recommendation = "Maintain current attacking pattern.";
    let priority = InsightPriority.Low;

    if (wing != null && wing > 0.65 && (through == null || through < 0.05)) {
      title = "Attack is too flank-dependent";
      summary = "Chances rely almost entirely on wide play.";
      explanation =
        "Very high wide-attack share with limited through-ball threat makes the attack easy to defend once wide 1v1s are cancelled.";
      recommendation =
        "Design third-man combinations through the half-space and reward through-ball attempts in training.";
      priority = InsightPriority.Medium;
    } else if (central != null && central > 0.6 && (crosses == null || crosses < 0.05)) {
      title = "Missing wide threat";
      summary = "Attack is centralized with little use of the flanks.";
      explanation =
        "High central-attack share with low crossing frequency means the opposition can compress the central lane.";
      recommendation =
        "Occupy the far post with a runner and instruct full-backs to overlap on the weak side.";
      priority = InsightPriority.Medium;
    } else if (
      left != null &&
      right != null &&
      Math.abs(left - right) > 0.2
    ) {
      title = "Attack is one-sided";
      summary = `Attacks are concentrated on the ${left > right ? "left" : "right"} side.`;
      explanation =
        "Side-usage gap is large — opponents can shift their block and neutralise the strong side.";
      recommendation =
        "Switch play through the pivot and demand cross-field diagonals to the underused winger.";
      priority = InsightPriority.Medium;
    } else if (half != null && half > 0.3) {
      title = "Exploit half-space threat";
      summary = "Half-space usage is a real weapon.";
      explanation = "Half-space usage is notably high compared to typical attacking profiles.";
      recommendation =
        "Free the inside forward with underlapping runs and coach the striker to pin the far centre-back.";
      priority = InsightPriority.Low;
    }

    const metricSignal =
      wing != null && wing > 0.65 ? 70
      : left != null && right != null && Math.abs(left - right) > 0.2 ? 65
      : 45;

    const confidence = blendConfidence([finding.confidence, metricSignal]);

    return {
      id: "attacking.insight",
      title,
      summary,
      explanation,
      recommendation,
      priority,
      confidence,
      supportingFindings: ["attacking_style"],
      supportingMetrics: [
        "wing_attacks_pct",
        "central_attacks_pct",
        "half_space_usage",
        "crossing_frequency",
        "through_ball_frequency",
        "left_side_usage",
        "right_side_usage",
      ],
    };
  },
});
