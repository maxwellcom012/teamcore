import type { LocalMediaFile } from '../../core/contracts';
import { exportRangeError } from './video-export';

export interface SequenceClip {
  id: string;
  file: LocalMediaFile;
  start: number;
  end: number;
  duration: number;
  /** Shown as a caption when clip names are switched on for the export. */
  name?: string;
  /** A title card instead of video: `file` is a placeholder and start..end is how long it shows. */
  slide?: SlideCard;
}
export interface SlideCard { readonly title: string; readonly subtitle: string }
export function addSequenceClip(clips: readonly SequenceClip[], clip: SequenceClip): SequenceClip[] {
  const error = exportRangeError(clip.start, clip.end, clip.duration);
  if (error) throw new Error(error);
  return [...clips, clip];
}
export function moveSequenceClip(clips: readonly SequenceClip[], id: string, direction: -1 | 1): SequenceClip[] {
  const index = clips.findIndex(c => c.id === id);
  const target = index + direction;
  const next = [...clips];
  if (index < 0 || target < 0 || target >= clips.length) return next;
  [next[index], next[target]] = [next[target]!, next[index]!];
  return next;
}
export function sequenceDuration(clips: readonly SequenceClip[]): number {
  return clips.reduce((total, c) => total + c.end - c.start, 0);
}

/** Persist only reopenable native file references, never footage bytes. */
export function restoreSequence(raw: string): SequenceClip[] {
  const parsed: unknown = JSON.parse(raw);
  if (!Array.isArray(parsed)) throw new Error("Invalid saved sequence");
  return parsed.map((value: unknown) => {
    if (!value || typeof value !== "object") throw new Error("Invalid saved clip");
    const c = value as Record<string, unknown>;
    const f = c.file as Record<string, unknown> | undefined;
    if (typeof c.id !== "string" || typeof c.start !== "number" || typeof c.end !== "number" || typeof c.duration !== "number" || !f || typeof f.path !== "string" || typeof f.name !== "string" || typeof f.sourceUrl !== "string") throw new Error("Invalid saved source");
    const clip: SequenceClip = { id: c.id, start: c.start, end: c.end, duration: c.duration, file: { path: f.path, name: f.name, sourceUrl: f.sourceUrl } };
    addSequenceClip([], clip);
    return clip;
  });
}
