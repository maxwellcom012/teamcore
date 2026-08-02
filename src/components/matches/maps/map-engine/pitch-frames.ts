// Presentation-only pitch framings. The event data and geometry predicates
// never change — a frame is just the base viewBox rectangle (in the shared
// 150 x 100 pitch user-space) the stage starts from, plus the container
// aspect ratio that keeps on-screen units square.
//
// "attacking to the right" convention: the attacking goal is at x = 150.

export type PitchFrameKey = "full" | "half" | "box";

export interface PitchFrame {
  key: PitchFrameKey;
  label: string;
  /** Base viewBox in 150x100 pitch space. */
  rect: { x: number; y: number; w: number; h: number };
  /**
   * Presentation only: cropped framings are drawn upright (attacking goal at
   * the top) like the professional shot maps, so the card stays compact
   * instead of stretching across the full card width.
   */
  portrait?: boolean;
}

export const PITCH_FRAMES: Record<PitchFrameKey, PitchFrame> = {
  full: { key: "full", label: "Full pitch", rect: { x: 0, y: 0, w: 150, h: 100 } },
  half: { key: "half", label: "Attacking half", rect: { x: 75, y: 0, w: 75, h: 100 }, portrait: true },
  box: { key: "box", label: "Penalty area", rect: { x: 110, y: 8, w: 40, h: 84 }, portrait: true },
};

/** True when this base rectangle should be drawn upright. */
export function isPortraitRect(rect: { x: number; y: number; w: number; h: number }): boolean {
  return Object.values(PITCH_FRAMES).some(
    (f) =>
      f.portrait === true &&
      f.rect.x === rect.x &&
      f.rect.y === rect.y &&
      f.rect.w === rect.w &&
      f.rect.h === rect.h,
  );
}

export const FRAME_ORDER: readonly PitchFrameKey[] = ["full", "half", "box"];

export function frameOf(key: PitchFrameKey | undefined): PitchFrame {
  return PITCH_FRAMES[key ?? "full"];
}
