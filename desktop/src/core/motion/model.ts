import { EASE_IN_OUT, EASE_OUT, LINEAR, validEasing, type EasingSpec } from "./easing";

/**
 * Motion data of one graphic. It is part of the graphic in the saved scene, so
 * the editor, the frozen-frame preview, playback and the export all read the
 * same definition. Times are seconds on the graphic's own clock: 0 is the
 * moment it appears (pause blocks included).
 */
export const MOTION_VERSION = 1;

export type MotionProperty = "x" | "y" | "scaleX" | "scaleY" | "rotation" | "opacity" | "strokeWidth" | "fillOpacity" | "progress" | "pathProgress" | "color" | "visible";
export const MOTION_PROPERTIES: ReadonlyArray<{ id: MotionProperty; label: string; unit: string; base: number | string }> = [
  { id: "x", label: "Position X", unit: "% of picture", base: 0 },
  { id: "y", label: "Position Y", unit: "% of picture", base: 0 },
  { id: "scaleX", label: "Scale X", unit: "%", base: 100 },
  { id: "scaleY", label: "Scale Y", unit: "%", base: 100 },
  { id: "rotation", label: "Rotation", unit: "°", base: 0 },
  { id: "opacity", label: "Opacity", unit: "%", base: 100 },
  { id: "strokeWidth", label: "Stroke width", unit: "%", base: 100 },
  { id: "fillOpacity", label: "Fill opacity", unit: "%", base: 100 },
  { id: "progress", label: "Drawing progress", unit: "%", base: 100 },
  { id: "pathProgress", label: "Path progression", unit: "%", base: 0 },
  { id: "color", label: "Colour", unit: "", base: "#ffd400" },
  { id: "visible", label: "Visibility", unit: "1 = shown", base: 1 },
];

export type EffectType = "pulse" | "double_pulse" | "scale_in" | "scale_out" | "fade_in" | "fade_out" | "draw_on" | "draw_off" | "rotate" | "move" | "highlight" | "emphasis";
export const EFFECT_TYPES: ReadonlyArray<{ id: EffectType; label: string; loops: boolean }> = [
  { id: "fade_in", label: "Fade in", loops: false },
  { id: "fade_out", label: "Fade out", loops: false },
  { id: "scale_in", label: "Scale in", loops: false },
  { id: "scale_out", label: "Scale out", loops: false },
  { id: "draw_on", label: "Draw on", loops: false },
  { id: "draw_off", label: "Draw off", loops: false },
  { id: "pulse", label: "Pulse", loops: true },
  { id: "double_pulse", label: "Double pulse", loops: true },
  { id: "highlight", label: "Highlight", loops: true },
  { id: "emphasis", label: "Emphasis", loops: false },
  { id: "rotate", label: "Rotation", loops: true },
  { id: "move", label: "Movement", loops: false },
];

export type EffectDirection = "normal" | "reverse" | "pingpong";

export interface MotionEffect {
  readonly id: string;
  readonly type: EffectType;
  /** start = counted from the moment the graphic appears; end = finishes `delay` seconds before it leaves. */
  readonly anchor: "start" | "end";
  readonly delay: number;
  /** Seconds of one cycle. */
  readonly duration: number;
  readonly easing: EasingSpec;
  /** Number of cycles; 0 = repeats for as long as the graphic is shown. */
  readonly repeat: number;
  readonly direction: EffectDirection;
  /** Strength 0..1 (pulse size, scale distance, highlight strength). */
  readonly intensity: number;
  /** Movement: distance as a share of the picture (0.1 = 10% of its width / height). */
  readonly dx?: number;
  readonly dy?: number;
  /** Rotation: full turns per cycle. */
  readonly turns?: number;
}

export interface MotionKey {
  readonly id: string;
  /** Seconds on the graphic's own clock. */
  readonly t: number;
  readonly value: number | string;
  /** How the value travels from this key to the next one. */
  readonly easing: EasingSpec;
}
export interface MotionTrack {
  readonly property: MotionProperty;
  readonly keys: readonly MotionKey[];
}
export interface Motion {
  readonly version: 1;
  readonly effects: readonly MotionEffect[];
  readonly tracks: readonly MotionTrack[];
  /** Preset this motion was made from (for "restore defaults"). */
  readonly presetId?: string;
  /** Analyst-drawn relative path; its first point is zero displacement. */
  readonly path?: readonly { readonly x: number; readonly y: number }[];
}

export const EMPTY_MOTION: Motion = { version: 1, effects: [], tracks: [] };
const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));
const round = (value: number) => Math.round(value * 1000) / 1000;
export type IdSource = () => string;
let counter = 0;
export const defaultId: IdSource = () => (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `m-${Date.now().toString(36)}-${(counter += 1)}`);

export function hasMotion(motion: Motion | undefined | null): motion is Motion {
  return !!motion && (motion.effects.length > 0 || motion.tracks.some((t) => t.keys.length > 0));
}

const DEFAULT_DURATION: Record<EffectType, number> = { pulse: 1.2, double_pulse: 1.4, scale_in: 0.5, scale_out: 0.4, fade_in: 0.4, fade_out: 0.4, draw_on: 0.8, draw_off: 0.5, rotate: 4, move: 1, highlight: 1.6, emphasis: 0.6 };

export function createEffect(type: EffectType, patch: Partial<Omit<MotionEffect, "id" | "type">> = {}, id: IdSource = defaultId): MotionEffect {
  const loops = EFFECT_TYPES.find((e) => e.id === type)?.loops ?? false;
  const ending = type === "fade_out" || type === "scale_out" || type === "draw_off";
  return normalizeEffect({
    id: id(), type, anchor: ending ? "end" : "start", delay: 0, duration: DEFAULT_DURATION[type],
    easing: loops ? LINEAR : type === "move" ? EASE_IN_OUT : EASE_OUT,
    repeat: loops && type !== "rotate" ? 0 : type === "rotate" ? 0 : 1, direction: "normal", intensity: 0.5,
    ...(type === "move" ? { dx: 0.08, dy: 0 } : {}), ...(type === "rotate" ? { turns: 1 } : {}), ...patch,
  });
}

export function normalizeEffect(effect: MotionEffect): MotionEffect {
  const { dx, dy, turns, ...rest } = effect;
  return {
    ...rest,
    anchor: effect.anchor === "end" ? "end" : "start",
    delay: round(clamp(Number.isFinite(effect.delay) ? effect.delay : 0, 0, 600)),
    duration: round(clamp(Number.isFinite(effect.duration) ? effect.duration : 1, 0.05, 120)),
    easing: validEasing(effect.easing),
    repeat: Math.round(clamp(Number.isFinite(effect.repeat) ? effect.repeat : 1, 0, 999)),
    direction: effect.direction === "reverse" || effect.direction === "pingpong" ? effect.direction : "normal",
    intensity: clamp(Number.isFinite(effect.intensity) ? effect.intensity : 0.5, 0, 1),
    ...(effect.type === "move" ? { dx: clamp(Number.isFinite(dx) ? dx! : 0, -2, 2), dy: clamp(Number.isFinite(dy) ? dy! : 0, -2, 2) } : {}),
    ...(effect.type === "rotate" ? { turns: clamp(Number.isFinite(turns) ? turns! : 1, -20, 20) } : {}),
  };
}

// ---- effects ----------------------------------------------------------------

export const addEffect = (motion: Motion | undefined, effect: MotionEffect): Motion => ({ ...(motion ?? EMPTY_MOTION), effects: [...(motion?.effects ?? []), effect] });
export function patchEffect(motion: Motion, id: string, patch: Partial<Omit<MotionEffect, "id">>): Motion {
  let changed = false;
  const effects = motion.effects.map((e) => {
    if (e.id !== id) return e;
    const next = normalizeEffect({ ...e, ...patch });
    if (JSON.stringify(next) !== JSON.stringify(e)) changed = true;
    return next;
  });
  return changed ? { ...motion, effects } : motion;
}
export const removeEffect = (motion: Motion, id: string): Motion => (motion.effects.some((e) => e.id === id) ? { ...motion, effects: motion.effects.filter((e) => e.id !== id) } : motion);
/** A copy of the effect placed straight after the original. */
export function duplicateEffect(motion: Motion, id: string, ids: IdSource = defaultId): Motion {
  const index = motion.effects.findIndex((e) => e.id === id);
  if (index < 0) return motion;
  const source = motion.effects[index]!;
  const copy = normalizeEffect({ ...source, id: ids(), delay: source.repeat > 0 ? source.delay + source.duration * source.repeat : source.delay });
  return { ...motion, effects: [...motion.effects.slice(0, index + 1), copy, ...motion.effects.slice(index + 1)] };
}

// ---- keyframes --------------------------------------------------------------

const sortKeys = (keys: readonly MotionKey[]) => [...keys].sort((a, b) => a.t - b.t || a.id.localeCompare(b.id));
function validValue(property: MotionProperty, value: number | string): number | string | null {
  if (property === "color") return typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value) ? value.toLowerCase() : null;
  const n = Number(value);
  if (!Number.isFinite(n)) return null;
  if (property === "visible") return n >= 0.5 ? 1 : 0;
  if (property === "x" || property === "y") return clamp(n, -200, 200);
  if (property === "rotation") return clamp(n, -3600, 3600);
  if (property === "scaleX" || property === "scaleY" || property === "strokeWidth") return clamp(n, 1, 1000);
  return clamp(n, 0, property === "fillOpacity" ? 500 : 100);
}
export const trackOf = (motion: Motion | undefined, property: MotionProperty): MotionTrack | undefined => motion?.tracks.find((t) => t.property === property);
function withTrack(motion: Motion, property: MotionProperty, keys: readonly MotionKey[]): Motion {
  const others = motion.tracks.filter((t) => t.property !== property);
  return { ...motion, tracks: keys.length ? [...others, { property, keys: sortKeys(keys) }] : others };
}
/** Adds a key; a key already on this time (within a millisecond) is replaced. */
export function addKey(motion: Motion | undefined, property: MotionProperty, key: { t: number; value: number | string; easing?: EasingSpec }, ids: IdSource = defaultId): Motion {
  const base = motion ?? EMPTY_MOTION;
  const value = validValue(property, key.value);
  if (value == null || !Number.isFinite(key.t)) return base;
  const t = round(Math.max(0, key.t));
  const keys = (trackOf(base, property)?.keys ?? []).filter((k) => Math.abs(k.t - t) > 0.0005);
  return withTrack(base, property, [...keys, { id: ids(), t, value, easing: validEasing(key.easing ?? EASE_IN_OUT) }]);
}
export function patchKey(motion: Motion, property: MotionProperty, id: string, patch: Partial<Pick<MotionKey, "t" | "value" | "easing">>): Motion {
  const track = trackOf(motion, property);
  const current = track?.keys.find((k) => k.id === id);
  if (!track || !current) return motion;
  const value = patch.value == null ? current.value : validValue(property, patch.value);
  if (value == null) return motion;
  const t = patch.t == null || !Number.isFinite(patch.t) ? current.t : round(Math.max(0, patch.t));
  if (track.keys.some((k) => k.id !== id && Math.abs(k.t - t) <= 0.0005)) return motion;
  const next = { ...current, t, value, easing: patch.easing ? validEasing(patch.easing) : current.easing };
  if (JSON.stringify(next) === JSON.stringify(current)) return motion;
  return withTrack(motion, property, track.keys.map((k) => (k.id === id ? next : k)));
}
export function removeKey(motion: Motion, property: MotionProperty, id: string): Motion {
  const track = trackOf(motion, property);
  return track?.keys.some((k) => k.id === id) ? withTrack(motion, property, track.keys.filter((k) => k.id !== id)) : motion;
}
/** A copy of the key `shift` seconds later (never on top of another key). */
export function duplicateKey(motion: Motion, property: MotionProperty, id: string, shift = 0.5, ids: IdSource = defaultId): Motion {
  const track = trackOf(motion, property);
  const source = track?.keys.find((k) => k.id === id);
  if (!track || !source) return motion;
  let t = round(source.t + Math.max(0.01, shift));
  while (track.keys.some((k) => Math.abs(k.t - t) <= 0.0005)) t = round(t + 0.1);
  return withTrack(motion, property, [...track.keys, { ...source, id: ids(), t }]);
}
/** Every key time of the motion, in order, without repeats. */
export function keyTimes(motion: Motion | undefined): number[] {
  const times = new Set<number>();
  for (const track of motion?.tracks ?? []) for (const key of track.keys) times.add(key.t);
  return [...times].sort((a, b) => a - b);
}
export function neighbourKeyTime(motion: Motion | undefined, t: number, direction: -1 | 1): number | null {
  const times = keyTimes(motion);
  const found = direction > 0 ? times.find((time) => time > t + 0.0005) : [...times].reverse().find((time) => time < t - 0.0005);
  return found ?? null;
}

// ---- copies and saved data --------------------------------------------------

/** The same motion with fresh ids, for pasting onto another graphic. */
export function cloneMotion(motion: Motion, ids: IdSource = defaultId): Motion {
  return { ...motion, effects: motion.effects.map((e) => ({ ...e, id: ids() })), tracks: motion.tracks.map((t) => ({ ...t, keys: t.keys.map((k) => ({ ...k, id: ids() })) })) };
}

/** Saved motion read back safely: anything unreadable is dropped, so the graphic stays a valid static object. */
export function restoreMotion(value: unknown, ids: IdSource = defaultId): Motion | undefined {
  if (!value || typeof value !== "object") return undefined;
  const raw = value as { version?: unknown; effects?: unknown; tracks?: unknown; presetId?: unknown; path?: unknown };
  if (raw.version !== MOTION_VERSION) return undefined;
  const effects: MotionEffect[] = [];
  for (const e of Array.isArray(raw.effects) ? raw.effects as Array<Partial<MotionEffect>> : []) {
    if (!e || !EFFECT_TYPES.some((t) => t.id === e.type)) continue;
    effects.push(normalizeEffect({ ...createEffect(e.type!, {}, () => (typeof e.id === "string" && e.id ? e.id : ids())), ...e, id: typeof e.id === "string" && e.id ? e.id : ids() } as MotionEffect));
  }
  let motion: Motion = { version: 1, effects, tracks: [] };
  for (const t of Array.isArray(raw.tracks) ? raw.tracks as Array<Partial<MotionTrack>> : []) {
    if (!t || !MOTION_PROPERTIES.some((p) => p.id === t.property) || !Array.isArray(t.keys)) continue;
    const keys: MotionKey[] = [];
    for (const k of t.keys as Array<Partial<MotionKey>>) {
      const value = k?.value == null ? null : validValue(t.property!, k.value);
      if (value == null || !Number.isFinite(k.t)) continue;
      const time = round(Math.max(0, k.t!));
      if (keys.some((other) => Math.abs(other.t - time) <= 0.0005)) continue;
      keys.push({ id: typeof k.id === "string" && k.id ? k.id : ids(), t: time, value, easing: validEasing(k.easing) });
    }
    motion = withTrack(motion, t.property!, keys);
  }
  if (Array.isArray(raw.path) && raw.path.length >= 2 && raw.path.every(p => p && typeof p === "object" && Number.isFinite(p.x) && Number.isFinite(p.y))) {
    motion = { ...motion, path: raw.path.map(p => ({ x: Math.min(2, Math.max(-2, p.x)), y: Math.min(2, Math.max(-2, p.y)) })) };
  }
  if (!hasMotion(motion)) return undefined;
  return typeof raw.presetId === "string" && raw.presetId ? { ...motion, presetId: raw.presetId } : motion;
}
