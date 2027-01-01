import { ease } from "./easing";
import type { Motion, MotionEffect, MotionKey, MotionProperty, MotionTrack } from "./model";

/**
 * Deterministic evaluation: what a graphic looks like at a moment of its own
 * clock. No timers and no state — the editor, the frozen-frame preview,
 * playback and the export call this with a time and get the same pose.
 */
export interface MotionPose {
  /** Shift as a share of the picture. */
  readonly dx: number;
  readonly dy: number;
  readonly scaleX: number;
  readonly scaleY: number;
  /** Degrees around the graphic's centre. */
  readonly rotation: number;
  readonly opacity: number;
  /** Multipliers of the graphic's own stroke width and fill opacity. */
  readonly strokeScale: number;
  readonly fillScale: number;
  /** Share of the graphic already drawn, 0..1. */
  readonly progress: number;
  readonly color: string | null;
  readonly visible: boolean;
}
export const REST_POSE: MotionPose = { dx: 0, dy: 0, scaleX: 1, scaleY: 1, rotation: 0, opacity: 1, strokeScale: 1, fillScale: 1, progress: 1, color: null, visible: true };

const clamp01 = (value: number) => Math.min(1, Math.max(0, value));
/** 0 -> 1 -> 0, smooth at both ends. */
const swell = (u: number) => 0.5 - 0.5 * Math.cos(Math.PI * 2 * u);

/** When an effect starts on the graphic's clock; null when it is tied to an end the graphic does not have. */
export function effectStart(effect: MotionEffect, span: number): number | null {
  if (effect.anchor === "start") return effect.delay;
  if (!Number.isFinite(span)) return null;
  const cycles = Math.max(1, effect.repeat);
  return Math.max(0, span - effect.delay - effect.duration * cycles);
}
/** When it stops changing; Infinity when it repeats for as long as the graphic is shown. */
export function effectEnd(effect: MotionEffect, span: number): number | null {
  const start = effectStart(effect, span);
  if (start == null) return null;
  return effect.repeat === 0 && effect.anchor === "start" ? Number.POSITIVE_INFINITY : start + effect.duration * Math.max(1, effect.repeat);
}

/** Position inside the effect's cycle, 0..1, after repeat, direction and easing. */
export function effectProgress(effect: MotionEffect, time: number, span: number): number | null {
  const start = effectStart(effect, span);
  if (start == null) return null;
  const cycles = effect.repeat === 0 && effect.anchor === "start" ? Number.POSITIVE_INFINITY : Math.max(1, effect.repeat);
  const raw = (time - start) / effect.duration;
  let cycle: number, inside: number;
  if (raw <= 0) { cycle = 0; inside = 0; }
  else if (raw >= cycles) { cycle = cycles - 1; inside = 1; }
  else { cycle = Math.floor(raw); inside = raw - cycle; }
  const backwards = effect.direction === "reverse" || (effect.direction === "pingpong" && cycle % 2 === 1);
  const eased = ease(effect.easing, inside);
  return backwards ? 1 - eased : eased;
}

interface Mutable { dx: number; dy: number; scaleX: number; scaleY: number; rotation: number; opacity: number; strokeScale: number; fillScale: number; progress: number; color: string | null; visible: boolean }

function applyEffect(pose: Mutable, effect: MotionEffect, u: number): void {
  const i = effect.intensity;
  switch (effect.type) {
    case "fade_in": pose.opacity *= u; break;
    case "fade_out": pose.opacity *= 1 - u; break;
    case "scale_in": { const s = 1 - i + i * u; pose.scaleX *= s; pose.scaleY *= s; break; }
    case "scale_out": { const s = 1 - i * u; pose.scaleX *= s; pose.scaleY *= s; break; }
    case "draw_on": pose.progress *= u; break;
    case "draw_off": pose.progress *= 1 - u; break;
    case "pulse": { const s = 1 + 0.3 * i * swell(u); pose.scaleX *= s; pose.scaleY *= s; break; }
    case "double_pulse": {
      // Two beats and a rest: a strong beat, a softer one, then still.
      const beat = u < 0.35 ? swell(u / 0.35) : u < 0.7 ? 0.6 * swell((u - 0.35) / 0.35) : 0;
      const s = 1 + 0.3 * i * beat; pose.scaleX *= s; pose.scaleY *= s; break;
    }
    case "highlight": { const w = swell(u); pose.strokeScale *= 1 + 0.6 * i * w; pose.fillScale *= 1 + 0.8 * i * w; pose.opacity *= 1 - 0.3 * i * (1 - w); break; }
    case "emphasis": { const w = Math.sin(Math.PI * u); const s = 1 + 0.3 * i * w; pose.scaleX *= s; pose.scaleY *= s; pose.strokeScale *= 1 + 0.5 * i * w; break; }
    case "rotate": pose.rotation += 360 * (effect.turns ?? 1) * u; break;
    case "move": pose.dx += (effect.dx ?? 0) * u; pose.dy += (effect.dy ?? 0) * u; break;
  }
}

function hex(value: string): [number, number, number] {
  const n = Number.parseInt(value.replace("#", "").padEnd(6, "0").slice(0, 6), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
export function mixColor(from: string, to: string, t: number): string {
  const a = hex(from), b = hex(to), p = clamp01(t);
  return `#${a.map((value, i) => Math.round(value + (b[i]! - value) * p).toString(16).padStart(2, "0")).join("")}`;
}

/** Value of one keyframed property at a time: held before the first key and after the last, eased in between. */
export function trackValue(track: MotionTrack, time: number): number | string | null {
  const keys = track.keys;
  if (!keys.length) return null;
  const first = keys[0]!, last = keys[keys.length - 1]!;
  if (time <= first.t) return first.value;
  if (time >= last.t) return last.value;
  let from: MotionKey = first, to: MotionKey = last;
  for (let i = 1; i < keys.length; i += 1) {
    if (time < keys[i]!.t) { from = keys[i - 1]!; to = keys[i]!; break; }
  }
  if (track.property === "visible") return from.value;
  const p = ease(from.easing, (time - from.t) / Math.max(1e-9, to.t - from.t));
  if (track.property === "color") return mixColor(String(from.value), String(to.value), p);
  return Number(from.value) + (Number(to.value) - Number(from.value)) * p;
}

function applyTrack(pose: Mutable, property: MotionProperty, value: number | string): void {
  if (property === "color") { pose.color = String(value); return; }
  const n = Number(value);
  switch (property) {
    case "x": pose.dx += n / 100; break;
    case "y": pose.dy += n / 100; break;
    case "scaleX": pose.scaleX *= n / 100; break;
    case "scaleY": pose.scaleY *= n / 100; break;
    case "rotation": pose.rotation += n; break;
    case "opacity": pose.opacity *= n / 100; break;
    case "strokeWidth": pose.strokeScale *= n / 100; break;
    case "fillOpacity": pose.fillScale *= n / 100; break;
    case "progress": pose.progress *= n / 100; break;
    case "pathProgress": break;
    case "visible": if (n < 0.5) pose.visible = false; break;
  }
}

/**
 * The pose at `time` seconds after the graphic appeared. `span` is how long it
 * is shown (Infinity when it stays to the end of the video).
 */
export function evaluateMotion(motion: Motion | undefined | null, time: number, span = Number.POSITIVE_INFINITY): MotionPose {
  if (!motion || (!motion.effects.length && !motion.tracks.length)) return REST_POSE;
  const pose: Mutable = { ...REST_POSE };
  for (const effect of motion.effects) {
    const u = effectProgress(effect, time, span);
    if (u != null) applyEffect(pose, effect, u);
  }
  for (const track of motion.tracks) {
    const value = trackValue(track, time);
    if (value != null) applyTrack(pose, track.property, value);
  }
  if (motion.path && motion.path.length >= 2) {
    const progression = motion.tracks.find(t => t.property === "pathProgress");
    const value = progression ? trackValue(progression, time) : 0;
    const p = pointAlongPath(motion.path, Number(value ?? 0) / 100);
    pose.dx += p.x; pose.dy += p.y;
  }
  pose.opacity = clamp01(pose.opacity);
  pose.progress = clamp01(pose.progress);
  pose.scaleX = Math.max(0.001, pose.scaleX);
  pose.scaleY = Math.max(0.001, pose.scaleY);
  pose.strokeScale = Math.max(0.05, pose.strokeScale);
  pose.fillScale = Math.max(0, pose.fillScale);
  return pose;
}

/** Stretches of the graphic's clock during which its pose changes; `to` is Infinity for motion that repeats for ever. */
export function activeWindows(motion: Motion | undefined | null, span = Number.POSITIVE_INFINITY): Array<{ from: number; to: number; period: number | null }> {
  const out: Array<{ from: number; to: number; period: number | null }> = [];
  for (const effect of motion?.effects ?? []) {
    const from = effectStart(effect, span), to = effectEnd(effect, span);
    if (from == null || to == null) continue;
    const endless = !Number.isFinite(to);
    out.push({ from, to: Math.min(to, span), period: endless ? effect.duration * (effect.direction === "pingpong" ? 2 : 1) : null });
  }
  for (const track of motion?.tracks ?? []) {
    if (track.keys.length < 2) continue;
    const first = track.keys[0]!, last = track.keys[track.keys.length - 1]!;
    if (track.keys.every((k) => k.value === first.value)) continue;
    out.push({ from: first.t, to: Math.min(last.t, span), period: null });
  }
  return out.filter((w) => w.to > w.from);
}

/** Seconds until all non-repeating motion has finished (how long a preview has to run to show everything once). */
export function motionLength(motion: Motion | undefined | null, span = Number.POSITIVE_INFINITY): number {
  let end = 0;
  for (const w of activeWindows(motion, span)) end = Math.max(end, Number.isFinite(w.to) ? w.to : w.from + (w.period ?? 1) * 2);
  return end;
}

/**
 * How the pose behaves between two moments of the graphic's clock:
 * "still" = it does not change, a number = it only repeats with that period
 * (seconds), "changing" = every moment is different and must be drawn.
 */
export function motionBehaviour(motion: Motion | undefined | null, from: number, to: number, span = Number.POSITIVE_INFINITY): "still" | "changing" | number {
  let period = 0;
  for (const w of activeWindows(motion, span)) {
    if (w.to <= from + 1e-6 || w.from >= to - 1e-6) continue;
    if (w.period == null || w.from > from + 1e-6) return "changing";
    period = Math.max(period, w.period);
  }
  if (period === 0) return "still";
  // Several repeating effects only repeat together when the longest cycle is a whole number of each of the others.
  for (const w of activeWindows(motion, span)) {
    if (w.period == null || w.to <= from + 1e-6 || w.from >= to - 1e-6) continue;
    const ratio = period / w.period;
    if (Math.abs(ratio - Math.round(ratio)) > 1e-6) return "changing";
    // The cycle must also line up with the stretch's start.
    const offset = (from - w.from) / w.period;
    if (Math.abs(offset - Math.round(offset)) > 1e-6 && Math.abs(ratio - 1) > 1e-6) return "changing";
  }
  return period;
}

/** Arc-length interpolation along an explicitly drawn path; never infers player movement. */
export function pointAlongPath(points: readonly {x:number;y:number}[], progress:number): {x:number;y:number} {
  if (points.length < 2) return points[0] ?? {x:0,y:0};
  const lengths = points.slice(1).map((p,i) => Math.hypot(p.x - points[i]!.x,p.y - points[i]!.y));
  let remaining = lengths.reduce((a,b)=>a+b,0) * clamp01(progress);
  for (let i=0;i<lengths.length;i++) {
    const a=points[i]!, b=points[i+1]!, length=lengths[i]!;
    if (remaining <= length && length>0) { const t=remaining/length;return {x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t}; }
    remaining-=length;
  }
  return points[points.length-1]!;
}
