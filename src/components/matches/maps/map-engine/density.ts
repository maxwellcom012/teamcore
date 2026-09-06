// Density handling — presentation only.
//
// Busy maps (a full match of passes) must stay readable, so every marker
// layer scales its glyph size and opacity with how many events are drawn.
// Nothing here filters or aggregates data: the same events are always shown,
// just at a weight that keeps the pitch legible.

/** Glyph size factor for `count` drawn events (1 = light map, 0.55 = dense). */
export function densityScale(count: number): number {
  if (count <= 40) return 1;
  if (count >= 400) return 0.55;
  return 1 - ((count - 40) / 360) * 0.45;
}

/** Base opacity for `count` drawn events, so overlapping strokes stay readable. */
export function densityOpacity(count: number): number {
  if (count <= 40) return 0.9;
  if (count >= 400) return 0.5;
  return 0.9 - ((count - 40) / 360) * 0.4;
}
