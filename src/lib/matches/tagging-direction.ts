// Non-blocking sanity check between a drawn action and the declared attacking
// direction of the half.
//
// Stored coordinates keep the raw tagging canvas, so the opponent goal sits at
// x=100 when we attack right and at x=0 when we attack left. A finishing action
// that lands in our OWN half almost always means the analyst drew it on the
// wrong side (or the half's direction setting is wrong). We only warn — the tag
// is never rejected and nothing is corrected silently.

const FINISHING = new Set(["shot", "goal", "penalty", "chance_created"]);

export interface DirectionCheckInput {
  eventType: string;
  xStart?: number | null;
  xEnd?: number | null;
  /** True when our team attacks toward x=0 in this half. */
  attackingLeft?: boolean;
}

/** A human warning, or null when the drawing is consistent. */
export function directionWarning(input: DirectionCheckInput): string | null {
  if (!FINISHING.has(input.eventType)) return null;
  const raw = input.xEnd ?? input.xStart;
  if (raw == null) return null;
  // Project onto the shared frame where the opponent goal is always at 100.
  const oriented = input.attackingLeft ? 100 - raw : raw;
  if (oriented >= 50) return null;
  return `This ${input.eventType.replace("_", " ")} is drawn in our own half while we attack ${
    input.attackingLeft ? "left" : "right"
  } — check the point or the half's attacking direction.`;
}
