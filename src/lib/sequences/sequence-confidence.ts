// Sequence confidence / data-quality state.
//
// Confidence describes how much the RECONSTRUCTION can be trusted. It never
// changes the underlying events, metrics or outcome.

import type {
  SequenceConfidenceReport,
  SequenceMetrics,
  SequenceStartReason,
  SequenceTransitionStatus,
  SequenceVideoWindow,
} from "./sequence-types";

export function calculateSequenceConfidence(params: {
  startReason: SequenceStartReason;
  transitionStatus: SequenceTransitionStatus;
  metrics: SequenceMetrics;
  video: SequenceVideoWindow;
}): SequenceConfidenceReport {
  const { startReason, transitionStatus, metrics, video } = params;
  const reasons: string[] = [];

  if (metrics.totalEvents === 0) {
    return { level: "insufficient_data", reasons: ["No events"] };
  }

  let penalty = 0;

  if (startReason === "unknown") {
    reasons.push("Start of possession was not explicitly tagged");
    penalty += 2;
  }
  if (transitionStatus === "ambiguous") {
    reasons.push("Possession change was implied, not tagged");
    penalty += 1;
  }
  if (metrics.startPoint === null) {
    reasons.push("No pitch coordinates in this sequence");
    penalty += 2;
  } else if (metrics.missingSpatialData) {
    reasons.push("Some events have no pitch coordinates");
    penalty += 1;
  }
  if (!metrics.timingReliable) {
    reasons.push("Not enough timing data for duration or tempo");
    penalty += 1;
  }
  if (video.status === "unavailable") reasons.push("No video timing");
  else if (video.status === "incomplete") reasons.push("Incomplete video timing");

  if (metrics.startPoint === null && startReason === "unknown") {
    return { level: "insufficient_data", reasons };
  }

  const level = penalty === 0 ? "high" : penalty <= 2 ? "medium" : "low";
  return { level, reasons };
}
