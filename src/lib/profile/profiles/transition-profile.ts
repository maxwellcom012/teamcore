import { registerProfile } from "../core/profile-registry";
import { blendConfidence, readMetric } from "./_utils";

registerProfile({
  id: "transition.profile",
  title: "Transition Identity",
  category: "transition",
  requiresInsights: ["transition.insight"],
  requiresFindings: ["transition_style"],
  requiresMetrics: [
    "counter_attack_frequency",
    "transition_speed",
    "direct_regain_share",
    "counter_press_success",
  ],
  evaluate: (ctx) => {
    const finding = ctx.getFinding("transition_style");
    const insight = ctx.getInsight("transition.insight");
    if (!finding && !insight) return null;

    const counters = readMetric(ctx, "counter_attack_frequency");
    const speed = readMetric(ctx, "transition_speed");

    let style = "Controlled Transition";
    let description = "Team slows the game after regain to consolidate possession.";

    if (counters != null && counters > 0.25) {
      style = "Counter Attack Team";
      description = "Team looks to counter-attack immediately after regaining the ball.";
    } else if (speed != null && speed > 7) {
      style = "Fast Transition";
      description = "Transitions are vertical and executed at high speed.";
    }

    const parts = [finding?.confidence, insight?.confidence].filter(
      (n): n is number => typeof n === "number",
    );
    const confidence = blendConfidence(parts.length ? parts : [50]);

    return {
      id: "transition.profile",
      title: "Transition Identity",
      description,
      confidence,
      category: "transition",
      style,
      evidence: [
        "transition.insight",
        "transition_style",
        "counter_attack_frequency",
        "transition_speed",
        "direct_regain_share",
        "counter_press_success",
      ],
    };
  },
});
