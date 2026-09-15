// Live tagging validation (pure logic, Phase 7.7).
//
// The analyst tags WHAT happened and WHERE. Tactical phases are derived later by
// the Sequence Engine, so nothing here asks for a phase.
//
// This module never invents a value: it only reports what a new tag is missing,
// so the workspace can warn instead of silently saving false data. Historical
// events are never re-validated or rewritten.

export type TaggingIssueLevel = "blocking" | "warning";

export interface TaggingIssue {
  field:
    | "player"
    | "start"
    | "end"
    | "outcome"
    | "receiver"
    | "bodyPart"
    | "setPiece"
    | "notes"
    | "video"
    | "videoEnd";
  level: TaggingIssueLevel;
  message: string;
}

export interface TaggingRequirements {
  needsPlayer?: boolean;
  needsStart?: boolean;
  needsEnd?: boolean;
  needsReceiver?: boolean;
  needsBodyPart?: boolean;
  needsSetPiece?: boolean;
  needsNotes?: boolean;
  outcomeRequired?: boolean;
  outcomeChoices?: number;
}

export interface TaggingCandidate {
  playerId?: string | null;
  xStart?: number | null;
  xEnd?: number | null;
  relatedPlayerId?: string | null;
  outcome?: string | null;
  bodyPart?: string | null;
  setPiece?: string | null;
  note?: string | null;
  /** True when a video is attached to the current period. */
  videoAttached?: boolean;
  /** Video moment marked for the start of the action, if any. */
  videoStartMs?: number | null;
  /** Video moment marked for the end of the action (receive / block / out). */
  videoEndMs?: number | null;
  /** End moment of the previously saved action, used to catch repeated moments. */
  previousVideoEndMs?: number | null;
}


export function validateTagging(
  candidate: TaggingCandidate,
  requirements: TaggingRequirements,
): TaggingIssue[] {
  const issues: TaggingIssue[] = [];

  if (requirements.needsPlayer && !candidate.playerId) {
    issues.push({ field: "player", level: "blocking", message: "Select a player" });
  }
  if (requirements.needsStart && candidate.xStart == null) {
    issues.push({ field: "start", level: "blocking", message: "Pick the start location" });
  }
  if (requirements.needsEnd && candidate.xEnd == null) {
    issues.push({
      field: "end",
      level: "blocking",
      message: "Pick the end location (drag from start to where the ball arrived)",
    });
  }
  if (requirements.needsReceiver && !candidate.relatedPlayerId) {
    issues.push({ field: "receiver", level: "blocking", message: "Confirm the receiver" });
  }
  if (requirements.needsBodyPart && !candidate.bodyPart) {
    issues.push({
      field: "bodyPart",
      level: "blocking",
      message: "Pick the body part used for the attempt",
    });
  }
  if (requirements.needsSetPiece && !candidate.setPiece) {
    issues.push({
      field: "setPiece",
      level: "blocking",
      message: "Say how the ball came into play (open play or which set piece)",
    });
  }
  if (
    requirements.outcomeRequired &&
    (requirements.outcomeChoices ?? 0) > 1 &&
    !candidate.outcome
  ) {
    issues.push({ field: "outcome", level: "blocking", message: "Pick a result" });
  }
  if (requirements.needsNotes && !(candidate.note ?? "").trim()) {
    issues.push({ field: "notes", level: "blocking", message: "Notes are required" });
  }
  if (candidate.videoAttached) {
    // The video is the authoritative clock. Both moments are filled
    // automatically from the live media position, so nothing is missing here;
    // what still matters is that time actually moves forward.
    if (
      candidate.videoStartMs != null &&
      candidate.videoEndMs != null &&
      candidate.videoEndMs < candidate.videoStartMs
    ) {
      // Equal moments are legitimate: an analyst usually pauses the video on the
      // action, so start and end land on the same frame. Only a moment that runs
      // BACKWARDS is impossible.
      issues.push({
        field: "videoEnd",
        level: "blocking",
        message: "The end moment is before the start moment",
      });
    }
    if (
      candidate.videoStartMs != null &&
      candidate.previousVideoEndMs != null &&
      candidate.videoStartMs < candidate.previousVideoEndMs
    ) {
      issues.push({
        field: "video",
        level: "blocking",
        message: "The action starts before the previous pass ended in this sequence",
      });
    }
  }


  return issues;
}

export function blockingIssues(issues: readonly TaggingIssue[]): TaggingIssue[] {
  return issues.filter((i) => i.level === "blocking");
}

export function canSaveTag(issues: readonly TaggingIssue[]): boolean {
  return blockingIssues(issues).length === 0;
}
