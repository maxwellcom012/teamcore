import { registerProfile } from "../core/profile-registry";
import { blendConfidence, readMetric } from "./_utils";

registerProfile({
  id: "possession.profile",
  title: "Possession Identity",
  category: "possession",
  requiresInsights: ["possession.insight"],
  requiresFindings: ["possession_style"],
  requiresMetrics: [
    "possession_share",
    "pass_completion_rate",
    "average_possession_duration",
  ],
  evaluate: (ctx) => {
    const finding = ctx.getFinding("possession_style");
    const insight = ctx.getInsight("possession.insight");
    if (!finding && !insight) return null;

    const share = readMetric(ctx, "possession_share");
    const completion = readMetric(ctx, "pass_completion_rate");

    let style = "Balanced";
    let description = "Team is comfortable with or without the ball across phases.";

    if (share != null && share > 0.6 && (completion == null || completion > 0.8)) {
      style = "Dominant Possession";
      description = "Team dictates the match through sustained ball dominance.";
    } else if (share != null && share < 0.4) {
      style = "Reactive";
      description = "Team concedes possession by design and reacts to the opponent's actions.";
    }

    const parts = [finding?.confidence, insight?.confidence].filter(
      (n): n is number => typeof n === "number",
    );
    const confidence = blendConfidence(parts.length ? parts : [50]);

    return {
      id: "possession.profile",
      title: "Possession Identity",
      description,
      confidence,
      category: "possession",
      style,
      evidence: [
        "possession.insight",
        "possession_style",
        "possession_share",
        "pass_completion_rate",
        "average_possession_duration",
      ],
    };
  },
});
