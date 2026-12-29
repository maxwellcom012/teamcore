import { z } from 'zod';
import type { KeyValueStore } from '../../services/video/media-index';

export const appSettingsSchema = z.object({
  theme: z.enum(['dark', 'light', 'system']),
  playbackRate: z.union([z.literal(0.25), z.literal(0.5), z.literal(1), z.literal(1.5), z.literal(2)]),
  frameStep: z.number().int().min(1).max(120),
  seekSeconds: z.number().min(0.1).max(120),
  freezeMs: z.union([z.literal(500), z.literal(1000), z.literal(2000), z.literal(3000), z.literal(5000)]),
  loop: z.boolean(),
  timeDisplay: z.enum(['timecode', 'clock']),
});
export type AppSettings = z.infer<typeof appSettingsSchema>;
export const APP_DEFAULTS: AppSettings = { theme: 'dark', playbackRate: 1, frameStep: 1, seekSeconds: 5, freezeMs: 1000, loop: false, timeDisplay: 'timecode' };
export const projectSettingsSchema = z.object({
  stroke: z.string().regex(/^#[\da-f]{6}$/i), strokeWidth: z.number().min(1).max(30),
  cameraTilt: z.number().min(15).max(90), live: z.boolean(), liveSpeed: z.number().min(0.5).max(2),
});
export type ProjectSettings = z.infer<typeof projectSettingsSchema>;
export const PROJECT_DEFAULTS: ProjectSettings = { stroke: '#ffd400', strokeWidth: 5, cameraTilt: 32, live: true, liveSpeed: 1 };

/** Invalid fields recover individually. Future versions are never overwritten. */
export function restoreSettings<T extends Record<string, unknown>>(raw: string | null, schema: z.ZodObject<any>, defaults: T, identity?: string): { value: T; writable: boolean; warning: string | null } {
  if (!raw) return { value: { ...defaults }, writable: true, warning: null };
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') throw new Error('Invalid settings');
    if (parsed.version !== undefined && parsed.version !== 0 && parsed.version !== 1) return { value: { ...defaults }, writable: false, warning: 'These settings were saved by a newer version. They have not been changed.' };
    if (identity && parsed.identity !== identity) return { value: { ...defaults }, writable: false, warning: 'Project settings identity does not match. Existing data has not been changed.' };
    const source = parsed.version === 1 ? parsed.values : { ...parsed, playbackRate: parsed.playbackRate ?? parsed.playbackSpeed };
    if (!source || typeof source !== 'object') throw new Error('Invalid settings');
    const value = { ...defaults }; let recovered = false;
    for (const key of Object.keys(defaults)) {
      if (source[key] === undefined) continue;
      const checked = schema.shape[key].safeParse(source[key]);
      if (checked.success) (value as Record<string, unknown>)[key] = checked.data;
      else recovered = true;
    }
    return { value, writable: true, warning: recovered ? 'Some invalid preferences were restored to safe defaults.' : null };
  } catch { return { value: { ...defaults }, writable: true, warning: 'Saved preferences could not be read. Defaults are in use; the original file is kept until you Apply.' }; }
}
export interface SettingsSnapshot<T> { values: T; ready: boolean; writable: boolean; warning: string | null; hasSaved: boolean }
export function createSettingsStore<T extends Record<string, unknown>>(kv: KeyValueStore, path: string, schema: z.ZodObject<any>, defaults: T, identity?: string) {
  let snapshot: SettingsSnapshot<T> = { values: { ...defaults }, ready: false, writable: false, warning: null, hasSaved: false };
  const listeners = new Set<() => void>();
  const emit = () => listeners.forEach(fn => fn());
  let loading: Promise<void> | null = null;
  let writes = Promise.resolve();
  return {
    get: () => snapshot,
    subscribe(fn: () => void) { listeners.add(fn); return () => { listeners.delete(fn); }; },
    load(): Promise<void> {
      return loading ??= kv.read(path).then(raw => { const result = restoreSettings(raw, schema, defaults, identity); snapshot = { values: result.value, ready: true, writable: result.writable, warning: result.warning, hasSaved: raw !== null }; emit(); }).catch(() => { snapshot = { ...snapshot, ready: true, warning: 'Local settings could not be read. Saving is disabled to protect existing preferences.' }; emit(); });
    },
    async apply(value: T) {
      if (!snapshot.ready || !snapshot.writable) throw new Error(snapshot.warning ?? 'Settings are still loading.');
      const valid = schema.parse(value) as T;
      const operation = writes.catch(() => undefined).then(async () => {
        await kv.write(path, JSON.stringify({ version: 1, ...(identity ? { identity } : {}), values: valid }));
        snapshot = { values: valid, ready: true, writable: true, warning: null, hasSaved: true }; emit();
      });
      writes = operation; return operation;
    },
  };
}
export type AppSettingsStore = ReturnType<typeof createSettingsStore<AppSettings>>;
export type ProjectSettingsStore = ReturnType<typeof createSettingsStore<ProjectSettings>>;
export const SETTINGS_SECTIONS = [
  ['general', 'General'], ['workspace', 'Workspace'], ['playback', 'Video & Playback'], ['timeline', 'Timeline & Clips'],
  ['drawing', 'Annotations & Drawing'], ['pitch', 'Pitch & Graphics'], ['hardware', 'Performance & Hardware'],
  ['cache', 'Proxy & Cache'], ['ai', 'AI & Tracking'], ['export', 'Export'], ['shortcuts', 'Keyboard Shortcuts'],
  ['projects', 'Projects & Storage'], ['about', 'About & Diagnostics'],
] as const;
export interface SettingsSection { id: string; title: string; description: string }
/** Future modules can register informational sections without changing persisted core schemas. */
export function createSettingsRegistry() {
  const entries = new Map<string, SettingsSection>(SETTINGS_SECTIONS.map(([id, title]) => [id, { id, title, description: '' }]));
  return { list: () => [...entries.values()], register(section: SettingsSection) { if (entries.has(section.id)) throw new Error('Settings section already registered'); entries.set(section.id, section); } };
}
