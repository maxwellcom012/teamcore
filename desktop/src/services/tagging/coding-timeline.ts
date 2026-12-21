/**
 * Coding timeline maths: the visible time window, its ruler, clip numbering
 * per track and dragging a clip block. Pure, so the timeline UI only draws.
 */
export interface TimeWindow {
  readonly start: number;
  readonly length: number;
}

export type DragMode = "start" | "end" | "move";

/** A dragged clip never gets shorter than this (or than it already is). */
export const MIN_CLIP_SECONDS = 0.5;

const round = (seconds: number) => Math.round(seconds * 1000) / 1000;

/** The whole video, or the page of `span` seconds that holds the playhead. */
export function timelineWindow(duration: number, span: number, time: number): TimeWindow {
  const total = Math.max(duration, 0.001);
  if (span <= 0 || total <= span) return { start: 0, length: total };
  const page = Math.floor(Math.max(0, time) / span) * span;
  return { start: Math.min(page, Math.max(0, total - span)), length: span };
}

const STEPS = [1, 2, 5, 10, 15, 30, 60, 120, 300, 600, 900, 1800, 3600] as const;

/** Round-number tick times inside the window, at most `maxTicks` of them. */
export function rulerTicks(window: TimeWindow, maxTicks = 12): number[] {
  const step = STEPS.find((s) => window.length / s <= maxTicks) ?? 3600;
  const ticks: number[] = [];
  for (let t = Math.ceil(window.start / step) * step; t < window.start + window.length; t += step) ticks.push(t);
  return ticks;
}

/** Number of each clip inside its track: 1 is the earliest. */
export function clipNumbers(clips: readonly { readonly id: string; readonly start: number }[]): Map<string, number> {
  const ordered = [...clips].sort((a, b) => a.start - b.start || a.id.localeCompare(b.id));
  return new Map(ordered.map((clip, index) => [clip.id, index + 1]));
}

/** The clip range after dragging one edge, or the whole block, by `delta` seconds. */
export function dragRange(
  clip: { readonly start: number; readonly end: number },
  mode: DragMode,
  delta: number,
  duration: number,
): { start: number; end: number } {
  const length = clip.end - clip.start;
  const least = Math.min(MIN_CLIP_SECONDS, length);
  if (mode === "start") return { start: round(Math.min(Math.max(0, clip.start + delta), clip.end - least)), end: clip.end };
  if (mode === "end") return { start: clip.start, end: round(Math.max(Math.min(duration, clip.end + delta), clip.start + least)) };
  const start = Math.min(Math.max(0, clip.start + delta), Math.max(0, duration - length));
  return { start: round(start), end: round(start + length) };
}
