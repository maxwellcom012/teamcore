/** Pure timeline time maths. Frame-based ranges use integers until the final seconds projection. */
export interface FrameClipTiming {
  readonly basis: "frame";
  readonly frameRate: number;
  readonly startFrame: number;
  /** First frame after the clip; the clip contains startFrame..endFrameExclusive-1. */
  readonly endFrameExclusive: number;
}
export interface TimeClipTiming { readonly basis: "time" }
export type ClipTiming = FrameClipTiming | TimeClipTiming;
export type TimelineDragMode = "start" | "end" | "move";
export interface TimelineRange { readonly start: number; readonly end: number }
export interface TimelineViewport { readonly start: number; readonly length: number }

const clean = (n: number) => Math.round(n * 1e9) / 1e9;

/** Quantize to whole source frames only when the caller has a usable constant-rate basis. */
export function frameRange(start: number, end: number, fps: number, duration: number): { start: number; end: number; timing: FrameClipTiming } {
  if (!(fps > 0) || !Number.isFinite(fps)) throw new Error("A positive source frame rate is required for frame-based editing.");
  const total = Math.max(1, Math.round(duration * fps));
  const first = Math.min(total - 1, Math.max(0, Math.round(start * fps)));
  const last = Math.min(total, Math.max(first + 1, Math.round(end * fps)));
  const timing: FrameClipTiming = { basis: "frame", frameRate: fps, startFrame: first, endFrameExclusive: last };
  return { start: clean(first / fps), end: clean(last / fps), timing };
}

/** Explicit fallback for unknown/VFR timing: preserve seconds and do not label them frame-accurate. */
export function timeRange(start: number, end: number): { start: number; end: number; timing: TimeClipTiming } {
  return { start: clean(start), end: clean(end), timing: { basis: "time" } };
}

export function rangeWithBasis(range: TimelineRange, fps: number, duration: number, frameBased: boolean): TimelineRange & { timing: ClipTiming } {
  return frameBased ? frameRange(range.start, range.end, fps, duration) : timeRange(range.start, range.end);
}

/** Nearest snap target inside the pointer tolerance; original time is returned when there is none. */
export function snapTime(time: number, targets: readonly number[], tolerance: number): number {
  let best = time;
  let distance = Math.max(0, tolerance);
  for (const target of targets) {
    if (!Number.isFinite(target)) continue;
    const d = Math.abs(target - time);
    if (d <= distance) { best = target; distance = d; }
  }
  return best;
}

/** Snap only the dragged edge; a moved block may snap either edge while preserving its duration. */
export function snapRange(range: TimelineRange, mode: TimelineDragMode, targets: readonly number[], tolerance: number): TimelineRange {
  if (mode === "start") return { ...range, start: snapTime(range.start, targets, tolerance) };
  if (mode === "end") return { ...range, end: snapTime(range.end, targets, tolerance) };
  const length = range.end - range.start;
  const start = snapTime(range.start, targets, tolerance);
  const end = snapTime(range.end, targets, tolerance);
  const startDistance = Math.abs(start - range.start);
  const endDistance = Math.abs(end - range.end);
  if (startDistance === 0 && endDistance === 0) return range;
  if (startDistance <= endDistance) return { start, end: clean(start + length) };
  return { start: clean(end - length), end };
}

/** Zoom around a time anchor (pointer or playhead), preserving its position in the viewport. */
export function zoomViewport(view: TimelineViewport, factor: number, anchor: number, duration: number): TimelineViewport {
  const total = Math.max(0.001, duration);
  const oldLength = Math.min(total, Math.max(0.001, view.length));
  const length = Math.min(total, Math.max(0.1, oldLength / Math.max(0.05, factor)));
  const ratio = Math.min(1, Math.max(0, (anchor - view.start) / oldLength));
  const start = Math.min(Math.max(0, total - length), Math.max(0, anchor - ratio * length));
  return { start: clean(start), length: clean(length) };
}

export function panViewport(view: TimelineViewport, delta: number, duration: number): TimelineViewport {
  const length = Math.min(Math.max(0.001, duration), view.length);
  const start = Math.min(Math.max(0, duration - length), Math.max(0, view.start + delta));
  return { start: clean(start), length: clean(length) };
}

export function fitViewport(duration: number): TimelineViewport {
  return { start: 0, length: Math.max(0.001, duration) };
}

/** A viewport that contains the playhead without jumping more than necessary. */
export function revealTime(view: TimelineViewport, time: number, duration: number): TimelineViewport {
  if (time >= view.start && time <= view.start + view.length) return view;
  return panViewport({ ...view, start: time - view.length / 2 }, 0, duration);
}
