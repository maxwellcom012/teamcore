// Shared pitch geometry constants for football visualization layers.
// Coordinate system: SVG user units in meters, viewBox "0 0 105 68".
// Callers supply normalized coordinates in [0, 1] on both axes;
// layers multiply by these constants when rendering.
export const PITCH_WIDTH = 105;
export const PITCH_HEIGHT = 68;

export interface NormalizedPoint {
  x: number; // [0, 1]
  y: number; // [0, 1]
}

export function toPitchX(x: number): number {
  return x * PITCH_WIDTH;
}

export function toPitchY(y: number): number {
  return y * PITCH_HEIGHT;
}
