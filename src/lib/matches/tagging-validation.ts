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
    | "notes"
    | "video"
    | "video_end";
  level: TaggingIssueLevel;
  message: string;
}

export interface TaggingRequirements {
  needsPlayer?: boolean;
  needsStart?: boolean;
  needsEnd?: boolean;
  needsReceiver?: boolean;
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
  note?: string | null;
  /** True when a video is attached to the current period. */
  videoAttached?: boolean;
  /** Video position captured when the tag started, if any. */
  videoStartMs?: number | null;
  /** Video position marked as the moment this action finished, if any. */
  videoEndMs?: number | null;
  /** Video file the current stamps belong to. */
  videoSourceId?: string | null;
  /** Stamps of the previously saved tag in this session, same video file. */
  previousVideoStartMs?: number | null;
  previousVideoEndMs?: number | null;
  previousVideoSourceId?: string | null;
}

/** A marked end must be strictly after the start — a zero-length clip is not a moment. */
export const MIN_VIDEO_WINDOW_MS = 200;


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
  if (candidate.videoAttached && candidate.videoStartMs == null) {
    // The video is the authoritative clock; a missing stamp means this tag
    // cannot be reviewed as a clip. It is reported, never faked.
    issues.push({
      field: "video",
      level: "warning",
      message: "No video moment captured for this tag",
    });
  }

  return issues;
}

export function blockingIssues(issues: readonly TaggingIssue[]): TaggingIssue[] {
  return issues.filter((i) => i.level === "blocking");
}

export function canSaveTag(issues: readonly TaggingIssue[]): boolean {
  return blockingIssues(issues).length === 0;
}
