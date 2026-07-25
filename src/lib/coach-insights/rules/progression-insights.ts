// Progression coaching insights.

import { registerInsight } from "../core/insight-registry";
import { InsightPriority } from "../core/insight-types";
import { blendConfidence, readMetric } from "./_utils";

registerInsight({
  id: "progression.insight",
  title: "Progression Coaching Insight",
  requiresFindings: ["progression_style"],
  requiresMetrics: [
    "verticality_index",
    "directness_index",
    "progressive_pass_ratio",
    "progressive_carry_ratio",
    "ball_progression_balance",
  ],
  evaluate: (ctx) => {
    const finding = ctx.getFinding("progression_style");
    if (!finding) return null;

    const vert = readMetric(ctx, "verticality_index");
    const direct = readMetric(ctx, "directness_index");
    const passRatio = readMetric(ctx, "progressive_pass_ratio");
    const carryRatio = readMetric(ctx, "progressive_carry_ratio");
    const balance = readMetric(ctx, "ball_progression_balance");

    let title = "Progression profile looks balanced";
    let summary = finding.summary;
    let explanation = `Progression currently identified as "${finding.title}".`;
    let recommendation = "Maintain current progression mix.";
    let priority = InsightPriority.Low;

    if (vert != null && vert < 0.35 && (passRatio == null || passRatio < 0.12)) {
      title = "Progression is too lateral";
      summary = "Team circulates the ball without moving it forward.";
      explanation =
        "Low verticality index and low progressive pass share indicate long possessions that don't produce upfield progression.";
      recommendation =
        "Reward forward passes into the half-space and demand a vertical option on every third touch.";
      priority = InsightPriority.Medium;
    } else if (direct != null && direct > 0.65 && (passRatio == null || passRatio < 0.15)) {
      title = "Progression is too direct and inefficient";
      summary = "High directness but low progressive pass success.";
      explanation =
        "Frequent long/vertical attempts aren't converting into meaningful progression — the ball keeps coming back.";
      recommendation =
        "Insert a short intermediate pass before the direct ball to fix the opposition and improve receiver quality.";
      priority = InsightPriority.High;
    } else if (balance != null && Math.abs(balance) > 0.2) {
      title = "Progression is one-sided";
      summary = "Ball progression is concentrated on a single flank.";
      explanation =
        "The ball-progression balance metric shows a strong lean to one side, making the team easier to defend.";
      recommendation =
        "Switch play earlier and involve the underused full-back in progression sequences.";
      priority = InsightPriority.Medium;
    } else if (carryRatio != null && carryRatio > 0.15) {
      title = "Leverage carrying threat";
      summary = "Progression is heavily driven by ball carriers.";
      explanation = "Progressive carry ratio is notably high while passing progression is average.";
      recommendation =
        "Design supporting runs off carriers and free central lanes so they can step past the first line.";
      priority = InsightPriority.Medium;
    }

    const metricSignal =
      vert != null && vert < 0.35
        ? 70
        : direct != null && direct > 0.65
          ? 75
          : balance != null && Math.abs(balance) > 0.2
            ? 65
            : 40;

    const confidence = blendConfidence([finding.confidence, metricSignal]);

    return {
      id: "progression.insight",
      title,
      summary,
      explanation,
      recommendation,
      priority,
      confidence,
      supportingFindings: ["progression_style"],
      supportingMetrics: [
        "verticality_index",
        "directness_index",
        "progressive_pass_ratio",
        "progressive_carry_ratio",
        "ball_progression_balance",
      ],
    };
  },
});
