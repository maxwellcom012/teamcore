import { registerProfile } from "../core/profile-registry";
import { blendConfidence, readMetric } from "./_utils";

registerProfile({
  id: "progression.profile",
  title: "Progression Identity",
  category: "progression",
  requiresInsights: ["progression.insight"],
  requiresFindings: ["progression_style"],
  requiresMetrics: [
    "vertical_progression_share",
    "lateral_circulation_share",
    "possession_share",
    "direct_play_index",
  ],
  evaluate: (ctx) => {
    const finding = ctx.getFinding("progression_style");
    const insight = ctx.getInsight("progression.insight");
    if (!finding && !insight) return null;

    const vertical = readMetric(ctx, "vertical_progression_share");
    const lateral = readMetric(ctx, "lateral_circulation_share");
    const possession = readMetric(ctx, "possession_share");
    const direct = readMetric(ctx, "direct_play_index");

    let style = "Balanced";
    let description = "Progression mixes vertical passes with lateral circulation.";

    if (direct != null && direct > 0.55) {
      style = "Direct";
      description = "Team progresses via direct forward passes and rapid vertical bursts.";
    } else if (vertical != null && vertical > 0.5) {
      style = "Vertical";
      description = "Team prefers vertical progression through the lines.";
    } else if (possession != null && possession > 0.6 && (lateral != null && lateral > 0.5)) {
      style = "Possession";
      description = "Team progresses slowly by circulating possession until openings appear.";
    }

    const parts = [finding?.confidence, insight?.confidence].filter(
      (n): n is number => typeof n === "number",
    );
    const confidence = blendConfidence(parts.length ? parts : [50]);

    return {
      id: "progression.profile",
      title: "Progression Identity",
      description,
      confidence,
      category: "progression",
      style,
      evidence: [
        "progression.insight",
        "progression_style",
        "vertical_progression_share",
        "lateral_circulation_share",
        "possession_share",
        "direct_play_index",
      ],
    };
  },
});
