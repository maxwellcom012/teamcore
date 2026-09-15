// Shot context requirements — body part and set-piece origin.
//
// One place decides which actions must carry this context. The xG model and the
// set-piece analysis both read these fields, so a shot tagged without them can
// only ever be counted, never explained. Historical rows are never rewritten:
// the requirement applies to NEW tags only, and what is missing in old data is
// reported by Analysis Readiness instead.

/** Actions where the finish itself must say which body part was used. */
export const BODY_PART_REQUIRED_TYPES = ["shot", "goal", "penalty"] as const;

/** Actions where the analysis needs to know how the ball came into play. */
export const SET_PIECE_REQUIRED_TYPES = ["shot", "goal"] as const;

export const BODY_PART_OPTIONS = [
  { value: "right_foot", label: "Right foot" },
  { value: "left_foot", label: "Left foot" },
  { value: "head", label: "Head" },
  { value: "other", label: "Other" },
] as const;

export const SET_PIECE_OPTIONS = [
  { value: "open_play", label: "Open play" },
  { value: "corner", label: "Corner" },
  { value: "free_kick", label: "Free kick" },
  { value: "throw_in", label: "Throw-in" },
  { value: "penalty", label: "Penalty" },
] as const;

export function bodyPartRequired(eventType: string): boolean {
  return (BODY_PART_REQUIRED_TYPES as readonly string[]).includes(eventType);
}

export function setPieceRequired(eventType: string): boolean {
  return (SET_PIECE_REQUIRED_TYPES as readonly string[]).includes(eventType);
}

/** A penalty is its own restart, so the value is known without asking. */
export function defaultSetPiece(eventType: string): string | null {
  return eventType === "penalty" ? "penalty" : null;
}
