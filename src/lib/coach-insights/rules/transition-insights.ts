// Transition coaching insights.

import { registerInsight } from "../core/insight-registry";
import { InsightPriority } from "../core/insight-types";
import { blendConfidence, readMetric } from "./_utils";

registerInsight({
  id: "transition.insight",
  title: "Transition Coaching Insight",
  requiresFindings: ["transition_style"],
  requiresMetrics: [
    "fast_transition_pct",
    "slow_transition_pct",
    "counter_attack_frequency",
    "transition_directness",
  ],
  evaluate: (ctx) => {
    const finding = ctx.getFinding("transition_style");
    if (!finding) return null;

    const fast = readMetric(ctx, "fast_transition_pct");
    const slow = readMetric(ctx, "slow_transition_pct");
    const counter = readMetric(ctx, "counter_attack_frequency");
    const direct = readMetric(ctx, "transition_directness");

    let title = "Transition behaviour looks appropriate";
    let summary = finding.summary;
    let explanation = `Transitions currently identified as "${finding.title}".`;
    let recommendation = "Maintain current transition approach.";
    let priority = InsightPriority.Low;

    if (fast != null && fast > 0.55 && counter != null && counter < 0.04) {
      title = "Fast transitions rarely reach the box";
      summary = "Team breaks quickly but seldom converts it into a real counter.";
      explanation =
        "High fast-transition share paired with low counter-attack frequency means the initial vertical pass isn't finding runners.";
      recommendation =
        "Coach the first receiver to look forward before turning and time third-man runs beyond the ball carrier.";
      priority = InsightPriority.Medium;
    } else if (slow != null && slow > 0.55 && direct != null && direct > 0.5) {
      title = "Controlled transitions are too direct";
      summary = "Team supposedly reorganises after regains but still plays straight forward.";
      explanation =
        "Slow-transition share is dominant while transition directness is high — the reset pass keeps going long instead of settling possession.";
      recommendation = "Use the pivot as a mandatory outlet after regains before any forward pass.";
      priority = InsightPriority.Medium;
    } else if (fast != null && fast < 0.35 && counter != null && counter > 0.06) {
      title = "Counter-attacking opportunity underused";
      summary = "Team creates counter chances but rarely commits to fast transitions.";
      explanation =
        "Fast-transition share is low even though counter-attack frequency indicates the moment exists.";
      recommendation =
        "Free the wingers to break early on regains and add a runner from midfield on every recovery.";
      priority = InsightPriority.Medium;
    }

    const metricSignal =
      fast != null && counter != null && fast > 0.55 && counter < 0.04
        ? 70
        : slow != null && direct != null && slow > 0.55 && direct > 0.5
          ? 65
          : fast != null && counter != null && fast < 0.35 && counter > 0.06
            ? 70
            : 40;

    const confidence = blendConfidence([finding.confidence, metricSignal]);

    return {
      id: "transition.insight",
      title,
      summary,
      explanation,
      recommendation,
      priority,
      confidence,
      supportingFindings: ["transition_style"],
      supportingMetrics: [
        "fast_transition_pct",
        "slow_transition_pct",
        "counter_attack_frequency",
        "transition_directness",
      ],
    };
  },
});
