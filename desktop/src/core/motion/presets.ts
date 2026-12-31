import { EASE_IN_OUT, EASE_OUT, LINEAR } from "./easing";
import { cloneMotion, createEffect, defaultId, restoreMotion, type EffectType, type IdSource, type Motion, type MotionEffect } from "./model";

/**
 * Animation presets. Every built-in preset is a list of effect definitions of
 * the one motion engine — no preset has drawing code of its own. Built-in
 * presets belong to the program and cannot be changed; a preset the analyst
 * saves is a copy of a graphic's motion and is kept for all projects.
 */
export type PresetCategory = "ring" | "arrow" | "area" | "text";
export const PRESET_CATEGORIES: ReadonlyArray<{ id: PresetCategory; label: string }> = [
  { id: "ring", label: "Rings & highlights" },
  { id: "arrow", label: "Arrows & lines" },
  { id: "area", label: "Areas & zones" },
  { id: "text", label: "Text & labels" },
];
export interface MotionPreset {
  readonly id: string;
  readonly name: string;
  readonly category: PresetCategory;
  readonly builtIn: boolean;
  readonly description?: string;
  readonly motion: Motion;
}

type Part = [EffectType, Partial<Omit<MotionEffect, "id" | "type">>?];
function builtIn(id: string, name: string, category: PresetCategory, description: string, parts: readonly Part[]): MotionPreset {
  let n = 0;
  const ids: IdSource = () => `${id}-${(n += 1)}`;
  return { id, name, category, builtIn: true, description, motion: { version: 1, presetId: id, effects: parts.map(([type, patch]) => createEffect(type, patch, ids)), tracks: [] } };
}

export const BUILT_IN_PRESETS: readonly MotionPreset[] = [
  // Rings
  builtIn("ring-static", "Static ring", "ring", "No motion: the ring simply appears.", []),
  builtIn("ring-focus", "Player focus", "ring", "Scales and fades in, then one soft emphasis.", [["scale_in", { duration: 0.45, intensity: 0.3 }], ["fade_in", { duration: 0.35 }], ["emphasis", { delay: 0.45, duration: 0.7, intensity: 0.5, easing: EASE_IN_OUT }]]),
  builtIn("ring-pulse", "Smooth pulse", "ring", "Breathes in and out for as long as it is shown.", [["fade_in", { duration: 0.3 }], ["pulse", { duration: 1.2, intensity: 0.5, repeat: 0 }]]),
  builtIn("ring-double-pulse", "Double pulse", "ring", "Two beats and a rest, repeating.", [["fade_in", { duration: 0.3 }], ["double_pulse", { duration: 1.4, intensity: 0.6, repeat: 0 }]]),
  builtIn("ring-scale-emphasis", "Scale emphasis", "ring", "Arrives small, grows to size and settles.", [["scale_in", { duration: 0.6, intensity: 0.5, easing: { kind: "bezier", bezier: [0.34, 1.4, 0.64, 1] } }], ["fade_in", { duration: 0.25 }]]),
  builtIn("ring-fade-in", "Fade in", "ring", "Fades in and fades out before it leaves.", [["fade_in", { duration: 0.5 }], ["fade_out", { duration: 0.4 }]]),
  builtIn("ring-draw-on", "Draw on", "ring", "The ring is drawn around the player.", [["draw_on", { duration: 0.8, easing: EASE_IN_OUT }]]),
  builtIn("ring-highlight", "Continuous highlight", "ring", "The line and its light swell gently, without changing size.", [["fade_in", { duration: 0.3 }], ["highlight", { duration: 1.6, intensity: 0.6, repeat: 0 }]]),
  builtIn("ring-pulse-fade", "Pulse + fade", "ring", "Three pulses, then it fades away.", [["fade_in", { duration: 0.3 }], ["pulse", { delay: 0.3, duration: 0.9, intensity: 0.6, repeat: 3 }], ["fade_out", { duration: 0.5 }]]),
  builtIn("ring-smooth-reveal", "Smooth reveal", "ring", "Draws on while fading in.", [["draw_on", { duration: 0.7, easing: EASE_IN_OUT }], ["fade_in", { duration: 0.5 }]]),
  builtIn("ring-tactical-emphasis", "Tactical emphasis", "ring", "Appears, then two firm emphasis beats.", [["fade_in", { duration: 0.25 }], ["emphasis", { delay: 0.3, duration: 0.5, intensity: 0.7, repeat: 2, easing: EASE_IN_OUT }]]),
  // Arrows
  builtIn("arrow-direction-reveal", "Direction reveal", "arrow", "Draws from its start and fades in.", [["draw_on", { duration: 0.6 }], ["fade_in", { duration: 0.3 }]]),
  builtIn("arrow-draw-on", "Draw-on", "arrow", "Draws itself from start to tip.", [["draw_on", { duration: 0.9, easing: EASE_IN_OUT }]]),
  builtIn("arrow-moving", "Moving arrow", "arrow", "Slides forward along its direction and back, repeating.", [["fade_in", { duration: 0.25 }], ["move", { duration: 0.9, dx: 0.02, dy: 0, repeat: 0, direction: "pingpong", easing: EASE_IN_OUT }]]),
  builtIn("arrow-passing", "Passing direction", "arrow", "A quick draw-on, then one emphasis of the line.", [["draw_on", { duration: 0.45, easing: EASE_OUT }], ["highlight", { delay: 0.45, duration: 0.8, intensity: 0.7, repeat: 1 }]]),
  builtIn("arrow-running-route", "Running route", "arrow", "A slow draw-on that follows the run, and a draw-off before it leaves.", [["draw_on", { duration: 1.4, easing: LINEAR }], ["draw_off", { duration: 0.5 }]]),
  // Areas
  builtIn("area-zone-reveal", "Zone reveal", "area", "Grows from its centre while fading in.", [["scale_in", { duration: 0.6, intensity: 0.25 }], ["fade_in", { duration: 0.5 }]]),
  builtIn("area-highlight", "Area highlight", "area", "The fill breathes for as long as the area is shown.", [["fade_in", { duration: 0.4 }], ["highlight", { duration: 2, intensity: 0.5, repeat: 0 }]]),
  builtIn("area-fade-in", "Fade-in area", "area", "Fades in and out.", [["fade_in", { duration: 0.6 }], ["fade_out", { duration: 0.5 }]]),
  builtIn("area-space-emphasis", "Tactical space emphasis", "area", "Appears, then pulses twice.", [["fade_in", { duration: 0.35 }], ["pulse", { delay: 0.35, duration: 0.8, intensity: 0.25, repeat: 2 }]]),
  // Text
  builtIn("text-fade-in", "Fade-in label", "text", "Fades in and out.", [["fade_in", { duration: 0.4 }], ["fade_out", { duration: 0.3 }]]),
  builtIn("text-slide-in", "Slide-in label", "text", "Slides in from the left while fading in.", [["move", { duration: 0.45, dx: -0.04, dy: 0, direction: "reverse", easing: { kind: "easeIn" } }], ["fade_in", { duration: 0.35 }]]),
  builtIn("text-number-reveal", "Number reveal", "text", "Pops up from small with a slight overshoot.", [["scale_in", { duration: 0.4, intensity: 0.6, easing: { kind: "bezier", bezier: [0.34, 1.56, 0.64, 1] } }], ["fade_in", { duration: 0.2 }]]),
  builtIn("text-callout", "Tactical callout", "text", "Fades in, one emphasis, fades out.", [["fade_in", { duration: 0.3 }], ["emphasis", { delay: 0.3, duration: 0.5, intensity: 0.4, easing: EASE_IN_OUT }], ["fade_out", { duration: 0.3 }]]),
];

const RING_KINDS = new Set(["ring", "neon_ring", "disc_ring", "ellipse", "spotlight", "player_marker"]);
const AREA_KINDS = new Set(["rectangle", "polygon", "zone_3d"]);
const TEXT_KINDS = new Set(["text", "label", "player_tag", "pitch_text"]);
export function presetCategoryOf(kind: string): PresetCategory {
  return RING_KINDS.has(kind) ? "ring" : AREA_KINDS.has(kind) ? "area" : TEXT_KINDS.has(kind) ? "text" : "arrow";
}

export const builtInPreset = (id: string | undefined) => BUILT_IN_PRESETS.find((p) => p.id === id) ?? null;

/** The preset's motion as a fresh copy for one graphic; an empty preset removes the motion. */
export function motionFromPreset(preset: MotionPreset, ids: IdSource = defaultId): Motion | undefined {
  if (!preset.motion.effects.length && !preset.motion.tracks.length) return undefined;
  return { ...cloneMotion(preset.motion, ids), presetId: preset.id };
}

// ---- presets saved by the analyst -------------------------------------------

export interface PresetDocument { readonly version: 1; readonly presets: readonly MotionPreset[] }
export const EMPTY_PRESETS: PresetDocument = { version: 1, presets: [] };

export function savePreset(document: PresetDocument, preset: { id: string; name: string; category: PresetCategory; motion: Motion }): PresetDocument {
  const name = preset.name.trim();
  if (!name) throw new Error("Give the preset a name.");
  const taken = [...BUILT_IN_PRESETS, ...document.presets].some((p) => p.id !== preset.id && p.category === preset.category && p.name.toLowerCase() === name.toLowerCase());
  if (taken) throw new Error("A preset with this name already exists.");
  const { presetId: _from, ...motion } = preset.motion;
  const saved: MotionPreset = { id: preset.id, name, category: preset.category, builtIn: false, motion };
  return { version: 1, presets: [...document.presets.filter((p) => p.id !== preset.id), saved] };
}
/** A copy the analyst owns; works for built-in presets too. */
export function duplicatePreset(document: PresetDocument, source: MotionPreset, id: string): PresetDocument {
  const names = new Set([...BUILT_IN_PRESETS, ...document.presets].filter((p) => p.category === source.category).map((p) => p.name.toLowerCase()));
  let name = `${source.name} copy`, n = 2;
  while (names.has(name.toLowerCase())) { name = `${source.name} copy ${n}`; n += 1; }
  return savePreset(document, { id, name, category: source.category, motion: cloneMotion(source.motion) });
}
/** Built-in presets cannot be removed. */
export function deletePreset(document: PresetDocument, id: string): PresetDocument {
  return document.presets.some((p) => p.id === id) ? { version: 1, presets: document.presets.filter((p) => p.id !== id) } : document;
}
export const allPresets = (document: PresetDocument, category?: PresetCategory): MotionPreset[] =>
  [...BUILT_IN_PRESETS, ...document.presets].filter((p) => !category || p.category === category);

export function serializePresets(document: PresetDocument): string { return JSON.stringify(document); }
export function restorePresets(raw: string | null | undefined): PresetDocument {
  if (!raw) return EMPTY_PRESETS;
  try {
    const parsed = JSON.parse(raw) as { version?: unknown; presets?: unknown };
    if (parsed.version !== 1 || !Array.isArray(parsed.presets)) return EMPTY_PRESETS;
    const presets: MotionPreset[] = [];
    for (const p of parsed.presets as Array<Partial<MotionPreset>>) {
      const motion = restoreMotion(p?.motion);
      if (!p || typeof p.id !== "string" || typeof p.name !== "string" || !p.name.trim() || !motion || !PRESET_CATEGORIES.some((c) => c.id === p.category)) continue;
      if (BUILT_IN_PRESETS.some((b) => b.id === p.id) || presets.some((x) => x.id === p.id)) continue;
      presets.push({ id: p.id, name: p.name.trim(), category: p.category!, builtIn: false, motion });
    }
    return { version: 1, presets };
  } catch { return EMPTY_PRESETS; }
}
