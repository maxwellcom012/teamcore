import { describe, expect, it } from 'vitest';
import { APP_DEFAULTS, PROJECT_DEFAULTS, appSettingsSchema, projectSettingsSchema, restoreSettings, createSettingsStore, createSettingsRegistry } from '../core/settings/model';
import { memoryKeyValueStore } from '../services/video/media-index';

describe('local typed settings', () => {
  it('migrates legacy preferences without losing supported values', () => {
    expect(restoreSettings(JSON.stringify({ version: 0, theme: 'light', playbackSpeed: 1.5 }), appSettingsSchema, APP_DEFAULTS).value).toEqual({ ...APP_DEFAULTS, theme: 'light', playbackRate: 1.5 });
  });
  it('recovers invalid individual fields without losing valid preferences', () => {
    const result = restoreSettings(JSON.stringify({ version: 1, values: { frameStep: -5, seekSeconds: 10, theme: 'light' } }), appSettingsSchema, APP_DEFAULTS);
    expect(result.value.frameStep).toBe(1); expect(result.value.seekSeconds).toBe(10); expect(result.value.theme).toBe('light'); expect(result.warning).not.toBeNull();
  });
  it('never overwrites a newer settings version', async () => {
    const kv = memoryKeyValueStore(); const original = JSON.stringify({ version: 9, values: {} }); kv.data.set('app', original);
    const store = createSettingsStore(kv, 'app', appSettingsSchema, APP_DEFAULTS); await store.load();
    await expect(store.apply(APP_DEFAULTS)).rejects.toThrow('newer version'); expect(kv.data.get('app')).toBe(original);
  });
  it('keeps global and project settings separate across reload', async () => {
    const kv = memoryKeyValueStore(); const app = createSettingsStore(kv, 'app', appSettingsSchema, APP_DEFAULTS);
    const project = createSettingsStore(kv, 'project', projectSettingsSchema, PROJECT_DEFAULTS, 'video-a');
    await Promise.all([app.load(), project.load()]); await app.apply({ ...APP_DEFAULTS, theme: 'light' }); await project.apply({ ...PROJECT_DEFAULTS, stroke: '#123456' });
    const reload = createSettingsStore(kv, 'project', projectSettingsSchema, PROJECT_DEFAULTS, 'video-a'); await reload.load(); expect(reload.get().values.stroke).toBe('#123456'); expect(app.get().values.theme).toBe('light');
    expect(JSON.parse(kv.data.get('app')!).version).toBe(1); expect(JSON.parse(kv.data.get('project')!).identity).toBe('video-a');
  });
  it('does not apply drafts or invalid values', async () => {
    const kv = memoryKeyValueStore(); const store = createSettingsStore(kv, 'app', appSettingsSchema, APP_DEFAULTS); await store.load();
    const draft = { ...store.get().values, theme: 'light' as const }; expect(store.get().values.theme).toBe('dark'); expect(kv.data.size).toBe(0);
    await expect(store.apply({ ...draft, frameStep: 0 })).rejects.toThrow(); expect(kv.data.size).toBe(0);
  });
  it('preserves active values and disk data on a write failure', async () => {
    const store = createSettingsStore({ read: async () => null, write: async () => { throw new Error('Disk full'); } }, 'app', appSettingsSchema, APP_DEFAULTS);
    await store.load(); await expect(store.apply({ ...APP_DEFAULTS, theme: 'light' })).rejects.toThrow('Disk full'); expect(store.get().values.theme).toBe('dark');
  });
  it('blocks writes after read failures and rejects project identity collisions', async () => {
    const store = createSettingsStore({ read: async () => { throw new Error('Access denied'); }, write: async () => { throw new Error('Must never write'); } }, 'app', appSettingsSchema, APP_DEFAULTS);
    await store.load(); expect(store.get().ready).toBe(true); expect(store.get().writable).toBe(false);
    const wrong = restoreSettings(JSON.stringify({ version: 1, identity: 'b', values: PROJECT_DEFAULTS }), projectSettingsSchema, PROJECT_DEFAULTS, 'a'); expect(wrong.writable).toBe(false);
  });
  it('serializes concurrent applies so the last saved settings win', async () => {
    const kv = memoryKeyValueStore(); const store = createSettingsStore(kv, 'app', appSettingsSchema, APP_DEFAULTS); await store.load();
    await Promise.all([store.apply({ ...APP_DEFAULTS, theme: 'light' }), store.apply({ ...APP_DEFAULTS, seekSeconds: 12 })]);
    expect(store.get().values.seekSeconds).toBe(12); expect(JSON.parse(kv.data.get('app')!).values.seekSeconds).toBe(12);
  });
  it('extends navigation and refuses duplicate section registrations', () => { const registry = createSettingsRegistry(); expect(registry.list()).toHaveLength(13); registry.register({ id: 'future', title: 'Future module', description: 'Not integrated' }); expect(registry.list()).toHaveLength(14); expect(() => registry.register({ id: 'general', title: 'Duplicate', description: '' })).toThrow(); });
  it('restores malformed storage without writing until Apply', async () => { const kv = memoryKeyValueStore(); kv.data.set('app', '{broken'); const store = createSettingsStore(kv, 'app', appSettingsSchema, APP_DEFAULTS); await store.load(); expect(kv.data.get('app')).toBe('{broken'); expect(store.get().warning).not.toBeNull(); await store.apply(APP_DEFAULTS); expect(JSON.parse(kv.data.get('app')!).values).toEqual(APP_DEFAULTS); });
});
