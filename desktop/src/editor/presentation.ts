import type { Annotation } from '../core/contracts/telestration-engine';
import type { Point } from '../core/contracts/telestration-engine';

/** Manual visual foreshortening only: not a calibrated camera or metre measurement. */
export function cameraSquash(angle = 32): number {
  return Math.sin(Math.min(90, Math.max(15, angle)) * Math.PI / 180);
}
/** Sample a timed entrance in a small, deterministic set of phases shared by export and preview. */
export function entrancePhase(annotation: Annotation, time: number, fps: number): number {
  const duration = annotation.style.motionSeconds ?? 0;
  if (!(duration > 0)) return 1;
  const progress = Math.min(1, Math.max(0, (time - annotation.startFrame / fps) / duration));
  return Math.min(1, (Math.floor(progress * 12) + 1) / 12);
}
export function partialPath(points: readonly Point[], phase: number): Point[] {
  if (points.length < 2) return [...points];
  const lengths = points.slice(1).map((p, i) => Math.hypot(p.x - points[i].x, p.y - points[i].y));
  let remaining = lengths.reduce((a, b) => a + b, 0) * Math.min(1, Math.max(0, phase));
  const out = [points[0]];
  for (let i = 0; i < lengths.length; i++) {
    const p = points[i], q = points[i + 1], length = lengths[i];
    if (remaining >= length) { out.push(q); remaining -= length; continue; }
    const t = length ? remaining / length : 0;
    out.push({ x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t });
    break;
  }
  return out;
}

/** Fast start, soft landing. */
export const easeOut = (p: number) => 1 - (1 - Math.min(1, Math.max(0, p))) ** 3;
/** Lands slightly past its size and settles back: the pop of a marker dropped on the pitch. */
export function easeBack(p: number): number {
  const q = Math.min(1, Math.max(0, p)) - 1, c = 1.70158;
  return 1 + (c + 1) * q * q * q + c * q * q;
}
