import type { LocalMediaFile } from '../../core/contracts';
import { exportRangeError } from './video-export';

export interface SequenceClip {
  id: string;
  file: LocalMediaFile;
  start: number;
  end: number;
  duration: number;
}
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
