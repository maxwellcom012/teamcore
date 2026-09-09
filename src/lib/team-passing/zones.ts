// Pitch zones used by the team passing analysis.
//
// One zone system for BOTH the completion grid and the origin → destination
// matrix, so a cell always means the same patch of grass. Coordinates arrive
// already oriented by the Team Statistics engine (we always attack towards
// +x), which is what makes zones comparable across matches and halves.
//
// 5 columns (length) x 3 rows (width) = 15 zones. The column edges line up
// with the thirds analysts talk about, and the row edges with left / centre /
// right of the pitch as seen facing the opposition goal.

export const ZONE_COLS = 5;
export const ZONE_ROWS = 3;
export const ZONE_COUNT = ZONE_COLS * ZONE_ROWS;

export const COL_LABELS = [
  "Def",
  "Def Mid",
  "Mid",
  "Att Mid",
  "Att",
] as const;

/** y = 0 is our left flank when facing the opposition goal (see channels.ts). */
export const ROW_LABELS = ["Left", "Centre", "Right"] as const;

export interface PitchZone {
  index: number;
  col: number;
  row: number;
  label: string;
  /** Normalized 0-100 bounds, ready for drawing. */
  xMin: number;
  xMax: number;
  yMin: number;
  yMax: number;
}

const COL_W = 100 / ZONE_COLS;
const ROW_H = 100 / ZONE_ROWS;

export const ZONES: readonly PitchZone[] = Array.from({ length: ZONE_COUNT }, (_, i) => {
  const col = i % ZONE_COLS;
  const row = Math.floor(i / ZONE_COLS);
  return {
    index: i,
    col,
    row,
    label: `${COL_LABELS[col]} ${ROW_LABELS[row]}`,
    xMin: col * COL_W,
    xMax: (col + 1) * COL_W,
    yMin: row * ROW_H,
    yMax: (row + 1) * ROW_H,
  };
});

const clamp = (v: number, max: number) => Math.max(0, Math.min(max - 0.0001, v));

/** The zone a point falls in, or null when the point was never tagged. */
export function zoneOf(
  x: number | null | undefined,
  y: number | null | undefined,
): PitchZone | null {
  if (x == null || y == null) return null;
  const col = Math.floor(clamp(x, 100) / COL_W);
  const row = Math.floor(clamp(y, 100) / ROW_H);
  return ZONES[row * ZONE_COLS + col] ?? null;
}

export const zoneLabel = (index: number) => ZONES[index]?.label ?? "Unknown";
