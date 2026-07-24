import { registerProfile } from "../core/profile-registry";
import { blendConfidence, readMetric } from "./_utils";

registerProfile({
  id: "attacking.profile",
  title: "Attacking Identity",
  category: "attacking",
  requiresInsights: ["attacking.insight"],
  requiresFindings: ["attacking_style"],
  requiresMetrics: [
    "wing_attacks_pct",
    "central_attacks_pct",
    "half_space_usage",
    "crossing_frequency",
    "through_ball_frequency",
  ],
  evaluate: (ctx) => {
    const finding = ctx.getFinding("attacking_style");
    const insight = ctx.getInsight("attacking.insight");
    if (!finding && !insight) return null;

    const wing = readMetric(ctx, "wing_attacks_pct");
    const central = readMetric(ctx, "central_attacks_pct");
    const half = readMetric(ctx, "half_space_usage");
    const crosses = readMetric(ctx, "crossing_frequency");
    const through = readMetric(ctx, "through_ball_frequency");

    let style = "Balanced Attacking";
    let description = "Attacking output distributes across flanks and central channels.";

    if (through != null && through > 0.1) {
      style = "Through Ball Oriented";
      description = "Team attacks primarily through vertical penetrating passes.";
    } else if (crosses != null && crosses > 0.15) {
      style = "Cross Oriented";
      description = "Team creates most chances through wide crosses into the box.";
    } else if (half != null && half > 0.3) {
      style = "Half-space Focused";
      description = "Attacks are built around dominant half-space occupation.";
    } else if (wing != null && wing > 0.6) {
      style = "Wide Attacking";
      description = "Attacks are concentrated on the flanks.";
    } else if (central != null && central > 0.55) {
      style = "Central Attacking";
      description = "Attacks funnel through the central channel.";
    }

    const parts = [finding?.confidence, insight?.confidence].filter(
      (n): n is number => typeof n === "number",
    );
    const confidence = blendConfidence(parts.length ? parts : [50]);

    return {
      id: "attacking.profile",
      title: "Attacking Identity",
      description,
      confidence,
      category: "attacking",
      style,
      evidence: [
        "attacking.insight",
        "attacking_style",
        "wing_attacks_pct",
        "central_attacks_pct",
        "half_space_usage",
        "crossing_frequency",
        "through_ball_frequency",
      ],
    };
  },
});
