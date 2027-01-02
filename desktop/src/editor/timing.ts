import type { Annotation, AnnotationScene, PauseBlock, TrackKey } from "../core/contracts/telestration-engine";

/**
 * Presentation time: the clock the viewer experiences. It is the video clock
 * with every pause block inserted, so graphics can appear, move and leave while
 * the picture stands still. Also the key points that make a graphic follow a
 * player. Pure numbers; the editor, the timeline and the export all read these.
 */

export const DEFAULT_PAUSE_SECONDS = 3;
export const MAX_PAUSE_SECONDS = 30;
/** Drag bounds on the output clock. A hold adds time, never trims source footage. */
export function draggedPause(pauses: readonly PauseBlock[], pause: PauseBlock, fps: number, sourceDuration: number, mode: "start" | "end" | "move", delta: number): { frame: number; seconds: number } {
  const others = pauses.filter(p => p.id !== pause.id);
  const start = presentAt(others, fps, pause.frame);
  const end = start + pause.seconds;
  const seconds = Math.round(clamp(mode === "end" ? pause.seconds + delta : mode === "start" ? pause.seconds - delta : pause.seconds, 0.5, MAX_PAUSE_SECONDS) * 1000) / 1000;
  const wanted = mode === "end" ? start : mode === "start" ? end - seconds : start + delta;
  const frame = Math.min(Math.max(0, Math.ceil(sourceDuration * fps) - 1), fromPresentation(others, fps, wanted).frame);
  return { frame, seconds };
}
/** Frames per second at which a followed graphic is drawn into an exported video. */
export const TRACK_FPS = 25;

const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));

/** Pause blocks in playing order; one per frame, never zero long. */
export function pausesOf(scene: Pick<AnnotationScene, "pauses">): PauseBlock[] {
  const seen = new Set<number>();
  return [...(scene.pauses ?? [])]
    .filter((p) => p.seconds > 0 && Number.isFinite(p.frame))
    .sort((a, b) => a.frame - b.frame)
    .filter((p) => (seen.has(p.frame) ? false : (seen.add(p.frame), true)));
}

/** Presentation seconds of a video frame, `hold` seconds into the pause on that frame. */
export function presentAt(pauses: readonly PauseBlock[], fps: number, frame: number, hold = 0): number {
  let time = frame / fps;
  for (const p of pauses) {
    if (p.frame < frame) time += p.seconds;
    else if (p.frame === Math.floor(frame)) time += clamp(hold, 0, p.seconds);
  }
  return time;
}

/** The video frame shown at a presentation time, and how far into a pause it is. */
export function fromPresentation(pauses: readonly PauseBlock[], fps: number, time: number): { frame: number; hold: number; pause: PauseBlock | null } {
  let shift = 0;
  let last: PauseBlock | null = null;
  for (const p of pauses) {
    const at = p.frame / fps + shift;
    if (time < at) break;
    if (time < at + p.seconds) return { frame: p.frame, hold: time - at, pause: p };
    shift += p.seconds;
    last = p;
  }
  const frame = Math.max(0, Math.floor((time - shift) * fps + 1e-6));
  return { frame, hold: last && last.frame === frame ? last.seconds : 0, pause: null };
}

/** Seconds of pause that have fully played before this video time. */
export function pauseShift(pauses: readonly PauseBlock[], fps: number, videoTime: number): number {
  let shift = 0;
  for (const p of pauses) if (p.frame / fps < videoTime - 1e-9) shift += p.seconds;
  return shift;
}

/** When a graphic is shown, in presentation seconds; `end` is Infinity when it stays to the end. */
export function spanOf(a: Annotation, pauses: readonly PauseBlock[], fps: number): { start: number; end: number } {
  const start = presentAt(pauses, fps, a.startFrame, a.startHold ?? 0);
  if (a.endFrame == null) return { start, end: Number.POSITIVE_INFINITY };
  const end = a.endHold != null ? presentAt(pauses, fps, a.endFrame, a.endHold) : presentAt(pauses, fps, a.endFrame + 1, 0);
  return { start, end: Math.max(end, start) };
}

/**
 * The same graphic with its first and last frame moved onto the presentation
 * clock (fractional frames), so everything that reads startFrame / endFrame
 * works unchanged with pauses.
 */
export function presented<T extends Annotation>(a: T, pauses: readonly PauseBlock[], fps: number): T {
  if (!pauses.length && a.startHold == null && a.endHold == null) return a;
  const span = spanOf(a, pauses, fps);
  return { ...a, startFrame: span.start * fps, endFrame: Number.isFinite(span.end) ? span.end * fps - 1 : null };
}

export function presentedScene(scene: AnnotationScene, fps: number): AnnotationScene {
  const pauses = pausesOf(scene);
  const annotations = scene.annotations.map((a) => presented(a, pauses, fps));
  return annotations.every((a, i) => a === scene.annotations[i]) ? scene : { ...scene, annotations };
}

/** True while a presented graphic is on screen at this presentation time. */
export function shownAt(a: Annotation, time: number, fps: number): boolean {
  if (a.hidden) return false;
  const frame = time * fps + 1e-6;
  return frame >= a.startFrame && (a.endFrame == null || frame < a.endFrame + 1);
}

// ---- pause blocks ---------------------------------------------------------

export const addPause = (pause: PauseBlock) => (scene: AnnotationScene): AnnotationScene => ({
  ...scene,
  pauses: [...(scene.pauses ?? []).filter((p) => p.frame !== pause.frame && p.id !== pause.id), { ...pause, seconds: clamp(pause.seconds, 0.5, MAX_PAUSE_SECONDS) }].sort((a, b) => a.frame - b.frame),
});

export const patchPause = (id: string, patch: Partial<Pick<PauseBlock, "frame" | "seconds">>) => (scene: AnnotationScene): AnnotationScene => {
  const current = (scene.pauses ?? []).find((p) => p.id === id);
  if (!current) return scene;
  const next = { ...current, ...patch };
  next.seconds = clamp(next.seconds, 0.5, MAX_PAUSE_SECONDS);
  next.frame = Math.max(0, Math.round(next.frame));
  // Two pauses never share a frame: the moved one keeps its place.
  if ((scene.pauses ?? []).some((p) => p.id !== id && p.frame === next.frame)) return scene;
  if (next.frame === current.frame && next.seconds === current.seconds) return scene;
  // Graphics that were timed inside this pause move with it.
  const annotations = scene.annotations.map((a) => {
    // Drawn on the paused frame only, or timed inside the pause.
    const only = a.startFrame === current.frame && a.endFrame === current.frame;
    const starts = a.startFrame === current.frame && (only || a.startHold != null), ends = a.endFrame === current.frame && (only || a.endHold != null);
    // Shrinking a hold cannot leave a graphic's offsets beyond the new hold.
    const startHold = a.startFrame === current.frame && a.startHold != null ? Math.min(a.startHold, next.seconds) : a.startHold;
    const endHold = a.endFrame === current.frame && a.endHold != null ? Math.min(a.endHold, next.seconds) : a.endHold;
    return starts || ends || startHold !== a.startHold || endHold !== a.endHold ? { ...a, ...(starts ? { startFrame: next.frame } : {}), ...(ends ? { endFrame: next.frame } : {}), ...(startHold != null ? { startHold } : {}), ...(endHold != null ? { endHold } : {}) } : a;
  });
  return { ...scene, annotations, pauses: (scene.pauses ?? []).map((p) => (p.id === id ? next : p)).sort((a, b) => a.frame - b.frame) };
};

export const removePause = (id: string) => (scene: AnnotationScene): AnnotationScene => {
  const gone = (scene.pauses ?? []).find((p) => p.id === id);
  if (!gone) return scene;
  const annotations = scene.annotations.map((a) => {
    if ((a.startFrame !== gone.frame || a.startHold == null) && (a.endFrame !== gone.frame || a.endHold == null)) return a;
    const { startHold: _s, endHold: _e, ...rest } = a;
    return { ...rest, ...(a.startFrame !== gone.frame && a.startHold != null ? { startHold: a.startHold } : {}), ...(a.endFrame !== gone.frame && a.endHold != null ? { endHold: a.endHold } : {}) } as Annotation;
  });
  return { ...scene, annotations, pauses: (scene.pauses ?? []).filter((p) => p.id !== id) };
};

/** The parts a clip is played in: running video, and stills held for a pause. */
export type ClipPiece =
  | { readonly kind: "play"; readonly from: number; readonly to: number; readonly present: number }
  | { readonly kind: "hold"; readonly at: number; readonly frame: number; readonly seconds: number; readonly present: number };

export function clipPieces(pauses: readonly PauseBlock[], fps: number, start: number, end: number): ClipPiece[] {
  const pieces: ClipPiece[] = [];
  let present = start + pauseShift(pauses, fps, start);
  let cursor = start;
  for (const p of pauses) {
    const at = p.frame / fps;
    if (at < start - 1e-9 || at >= end - 1e-9) continue;
    if (at - cursor > 1e-6) { pieces.push({ kind: "play", from: cursor, to: at, present }); present += at - cursor; }
    pieces.push({ kind: "hold", at, frame: p.frame, seconds: p.seconds, present });
    present += p.seconds;
    cursor = at;
  }
  if (end - cursor > 1e-6) pieces.push({ kind: "play", from: cursor, to: end, present });
  return pieces;
}

export const piecesDuration = (pieces: readonly ClipPiece[]) => pieces.reduce((sum, p) => sum + (p.kind === "play" ? p.to - p.from : p.seconds), 0);

// ---- following a player ---------------------------------------------------

export const isTracked = (a: Annotation) => (a.track?.length ?? 0) > 0;

/** Where a followed graphic sits at a video frame: it glides in a straight line between key points. */
export function trackOffset(track: readonly TrackKey[] | undefined, frame: number): { dx: number; dy: number } {
  if (!track?.length) return { dx: 0, dy: 0 };
  const first = track[0]!, last = track[track.length - 1]!;
  if (frame <= first.frame) return { dx: first.dx, dy: first.dy };
  if (frame >= last.frame) return { dx: last.dx, dy: last.dy };
  for (let i = 1; i < track.length; i += 1) {
    const a = track[i - 1]!, b = track[i]!;
    if (frame > b.frame) continue;
    const t = (frame - a.frame) / Math.max(1e-9, b.frame - a.frame);
    return { dx: a.dx + (b.dx - a.dx) * t, dy: a.dy + (b.dy - a.dy) * t };
  }
  return { dx: last.dx, dy: last.dy };
}

/** Adds or replaces the key point on this frame. */
export function withTrackKey(track: readonly TrackKey[] | undefined, key: TrackKey): TrackKey[] {
  const frame = Math.round(key.frame);
  return [...(track ?? []).filter((k) => k.frame !== frame), { frame, dx: key.dx, dy: key.dy }].sort((a, b) => a.frame - b.frame);
}

export function withoutTrackKey(track: readonly TrackKey[] | undefined, frame: number): TrackKey[] {
  return (track ?? []).filter((k) => k.frame !== Math.round(frame));
}

/** The graphic moved to where it is at this video frame. */
export function posed<T extends Annotation>(a: T, frame: number): T {
  if (!a.track?.length) return a;
  const { dx, dy } = trackOffset(a.track, frame);
  if (dx === 0 && dy === 0) return a;
  if ("box" in a) return { ...a, box: { ...a.box, x: a.box.x + dx, y: a.box.y + dy } };
  return { ...a, points: a.points.map((p) => ({ x: p.x + dx, y: p.y + dy })) } as T;
}

/**
 * A graphic's block moved on the timeline: `range` is its new first and last
 * moment in video seconds. Dragging only the start of a graphic that runs to
 * the end keeps it running to the end; moving the whole block carries its key points.
 */
export function retimed<T extends Annotation>(a: T, mode: "start" | "end" | "move", range: { start: number; end: number }, fps: number): T {
  const startFrame = mode === "end" ? a.startFrame : Math.max(0, Math.round(range.start * fps));
  const open = a.endFrame == null && mode !== "end";
  const endFrame = mode === "start" ? a.endFrame : open ? null : Math.max(startFrame, Math.round(range.end * fps) - 1);
  const shift = startFrame - a.startFrame;
  const { startHold, endHold, track, ...rest } = a;
  return {
    ...rest,
    startFrame,
    endFrame: endFrame == null ? null : Math.max(startFrame, endFrame),
    // A place inside a pause only means something on the frame it was set for.
    ...(startHold != null && shift === 0 ? { startHold } : {}),
    ...(endHold != null && endFrame === a.endFrame ? { endHold } : {}),
    ...(track ? { track: mode === "move" && shift !== 0 ? track.map((k) => ({ ...k, frame: k.frame + shift })) : track } : {}),
  } as T;
}
