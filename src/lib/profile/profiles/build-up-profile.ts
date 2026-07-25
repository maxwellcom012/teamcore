import { registerProfile } from "../core/profile-registry";
import { blendConfidence, readMetric } from "./_utils";

registerProfile({
  id: "build_up.profile",
  title: "Build-up Identity",
  category: "build_up",
  requiresInsights: ["build_up.insight"],
  requiresFindings: ["build_up_style"],
  requiresMetrics: [
    "build_up_success_rate",
    "average_build_up_speed",
    "long_ball_share",
    "short_pass_share",
  ],
  evaluate: (ctx) => {
    const finding = ctx.getFinding("build_up_style");
    const insight = ctx.getInsight("build_up.insight");
    if (!finding && !insight) return null;

    const success = readMetric(ctx, "build_up_success_rate");
    const speed = readMetric(ctx, "average_build_up_speed");
    const longs = readMetric(ctx, "long_ball_share");
    const shorts = readMetric(ctx, "short_pass_share");

    let style = "Mixed Build-up";
    let description = "Uses a balanced mix of short combinations and direct passes when building.";

    const isDirect =
      (longs != null && longs > 0.35) ||
      (speed != null && speed > 6) ||
      (shorts != null && shorts < 0.55);
    const isPatient =
      shorts != null &&
      shorts > 0.7 &&
      (longs == null || longs < 0.2) &&
      (speed == null || speed < 4);

    if (isPatient) {
      style = "Patient Positional Build-up";
      description = "Team builds slowly through short positional combinations to draw pressure.";
    } else if (isDirect) {
      style = "Direct Build-up";
      description = "Team bypasses midfield through direct/long passing to progress quickly.";
    }

    const parts = [
      finding?.confidence,
      insight?.confidence,
      success != null ? Math.round(success * 100) : undefined,
    ].filter((n): n is number => typeof n === "number");

    const confidence = blendConfidence(parts.length ? parts : [50]);

    return {
      id: "build_up.profile",
      title: "Build-up Identity",
      description,
      confidence,
      category: "build_up",
      style,
      evidence: [
        "build_up.insight",
        "build_up_style",
        "build_up_success_rate",
        "average_build_up_speed",
        "long_ball_share",
        "short_pass_share",
      ],
    };
  },
});
