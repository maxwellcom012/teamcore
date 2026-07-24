import { registerProfile } from "../core/profile-registry";
import { blendConfidence, readMetric } from "./_utils";

registerProfile({
  id: "defensive.profile",
  title: "Defensive Identity",
  category: "defensive",
  requiresInsights: ["defensive.insight"],
  requiresFindings: ["defensive_style"],
  requiresMetrics: [
    "defensive_line_height",
    "ppda",
    "high_press_intensity",
    "block_compactness",
  ],
  evaluate: (ctx) => {
    const finding = ctx.getFinding("defensive_style");
    const insight = ctx.getInsight("defensive.insight");
    if (!finding && !insight) return null;

    const lineHeight = readMetric(ctx, "defensive_line_height");
    const ppda = readMetric(ctx, "ppda");
    const pressIntensity = readMetric(ctx, "high_press_intensity");

    let style = "Mid Block";
    let description = "Team defends in a compact mid-block and waits to engage.";

    if (ppda != null && ppda < 8 && (pressIntensity == null || pressIntensity > 0.5)) {
      style = "Aggressive Pressing";
      description = "Team applies aggressive man-oriented pressure across the pitch.";
    } else if (lineHeight != null && lineHeight > 55 && (ppda == null || ppda < 12)) {
      style = "High Press";
      description = "Team defends with a high line and presses in the opposition half.";
    } else if (lineHeight != null && lineHeight < 35) {
      style = "Low Block";
      description = "Team defends deep in a compact low block.";
    } else if (ppda != null && ppda > 18) {
      style = "Passive Block";
      description = "Team rarely presses and prioritises shape over ball recovery.";
    }

    const parts = [finding?.confidence, insight?.confidence].filter(
      (n): n is number => typeof n === "number",
    );
    const confidence = blendConfidence(parts.length ? parts : [50]);

    return {
      id: "defensive.profile",
      title: "Defensive Identity",
      description,
      confidence,
      category: "defensive",
      style,
      evidence: [
        "defensive.insight",
        "defensive_style",
        "defensive_line_height",
        "ppda",
        "high_press_intensity",
        "block_compactness",
      ],
    };
  },
});
