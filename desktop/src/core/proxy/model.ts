import type { ResourceScheduler } from '../performance/resources';
import { z } from 'zod';
import { createSettingsStore } from '../settings/model';
import type { KeyValueStore, MediaIndexEntry } from '../../services/video/media-index';

export const proxySettingsSchema = z.object({
  height: z.union([z.literal(360), z.literal(540), z.literal(720), z.literal(1080)]),
  crf: z.number().int().min(15).max(35), bitrateKbps: z.number().int().min(250).max(20000),
  audio: z.boolean(), autoGenerate: z.boolean(), background: z.boolean(), maxConcurrent: z.number().int().min(1).max(2),
  storageLocation: z.string(), maxCacheBytes: z.number().min(256 * 1024 ** 2).max(10 * 1024 ** 4),
});
export type ProxySettings = z.infer<typeof proxySettingsSchema>;
export const PROXY_DEFAULTS: ProxySettings = { height: 720, crf: 23, bitrateKbps: 2500, audio: true, autoGenerate: false, background: true, maxConcurrent: 1, storageLocation: '', maxCacheBytes: 10 * 1024 ** 3 };
export const createProxySettings = (kv: KeyValueStore, userId: string) => createSettingsStore(kv, `settings/proxy-${userId}.json`, proxySettingsSchema, PROXY_DEFAULTS);
export type ProxySettingsStore = ReturnType<typeof createProxySettings>;
const sourceSchema = z.object({ path: z.string(), fingerprint: z.string(), sizeBytes: z.number(), modifiedAt: z.number(), width: z.number(), height: z.number(), frameRate: z.number().positive(), durationSeconds: z.number().positive(), videoCodec: z.string(), audio: z.boolean() });
const outputSchema = z.object({ path: z.string(), sizeBytes: z.number(), width: z.number(), height: z.number(), frameRate: z.number(), durationSeconds: z.number(), videoCodec: z.string(), source: sourceSchema });
export type ProxySource = z.infer<typeof sourceSchema>;
export type ProxyOutput = z.infer<typeof outputSchema>;
export interface ProxyStorage { root: string; usedBytes: number; availableBytes: number; resourceConcurrency: number }
export type ProxyState = 'Queued' | 'Processing' | 'Completed' | 'Failed' | 'Cancelled';
const jobSchema = z.object({ id: z.string(), mediaKey: z.string(), originalPath: z.string(), name: z.string(), cacheBase: z.string(), settings: proxySettingsSchema, state: z.enum(['Queued','Processing','Completed','Failed','Cancelled']), progress: z.number(), error: z.string().nullable(), createdAt: z.string(), completedAt: z.string().nullable(), output: outputSchema.nullable(), validity: z.enum(['valid','missing','outdated','incompatible','unknown']) });
export type ProxyJob = z.infer<typeof jobSchema>;
export interface ProxyTransport {
  available: boolean;
  defaultBase(): Promise<string>;
  storage(base: string): Promise<ProxyStorage>;
  recover(base: string): Promise<void>;
  completed?(base: string, id: string): Promise<ProxyOutput | null>;
  inspect(path: string): Promise<ProxySource>;
  generate(job: ProxyJob, progress: (fraction: number) => void): Promise<ProxyOutput>;
  cancel(id: string): Promise<void>;
  delete(base: string, path: string): Promise<void>;
  url(path: string): Promise<string>;
}
export function encodingKey(settings: ProxySettings) { return JSON.stringify([settings.height, settings.crf, settings.bitrateKbps, settings.audio]); }
export function matchesTiming(source: ProxySource, output: Pick<ProxyOutput, 'durationSeconds' | 'frameRate'>) { return Math.abs(source.durationSeconds - output.durationSeconds) <= Math.max(0.1, 2 / source.frameRate) && Math.abs(source.frameRate - output.frameRate) <= 0.01; }
export function createProxyManager(kv: KeyValueStore, userId: string, settings: ProxySettingsStore, transport: ProxyTransport, resources?: ResourceScheduler) {
  const catalogPath = `index/proxies-${userId}.json`;
  let snapshot: { ready: boolean; writable: boolean; jobs: readonly ProxyJob[]; warning: string | null; storage: ProxyStorage | null } = { ready: false, writable: false, jobs: [], warning: null, storage: null };
  const listeners = new Set<() => void>(); let writes = Promise.resolve(); let active = 0; let loading: Promise<void> | null = null; let pumping = false; let stopped = false;
  const protectedPaths = new Set<string>();
  const tasks = new Set<Promise<void>>();
  const emit = () => listeners.forEach(fn => fn());
  const set = (patch: Partial<typeof snapshot>) => { snapshot = { ...snapshot, ...patch }; emit(); };
  const save = () => { const data = JSON.stringify({ version: 1, jobs: snapshot.jobs }); const operation = writes.catch(() => undefined).then(() => kv.write(catalogPath, data)); writes = operation; return operation.catch(error => { set({ writable: false, warning: `Proxy catalog could not be saved: ${String(error)}. Generation is stopped to protect local metadata.` }); throw error; }); };
  const patch = (id: string, value: Partial<ProxyJob>) => set({ jobs: snapshot.jobs.map(j => j.id === id ? { ...j, ...value } : j) });
  const base = async () => settings.get().values.storageLocation || await transport.defaultBase();
  const refreshStorage = async () => { if (!transport.available) return; const storage = await transport.storage(await base()); set({ storage }); };
  const pump = async () => {
    if (pumping || stopped || !snapshot.ready || !snapshot.writable || !transport.available || !settings.get().ready || !settings.get().values.background) return;
    pumping = true;
    try {
      if (!snapshot.storage) await refreshStorage();
      const limit = Math.min(settings.get().values.maxConcurrent, snapshot.storage?.resourceConcurrency ?? 1);
      while (active < limit && snapshot.writable && !stopped) {
        const job = snapshot.jobs.find(j => j.state === 'Queued'); if (!job) break;
        const release = resources?.tryAcquire('proxy');
        if (resources && !release) break;
        active++; patch(job.id, { state: 'Processing', error: null });
        try { await save(); } catch { active--; release?.(); patch(job.id, { state: 'Failed', error: 'Catalog save failed; processing did not start.' }); break; }
        const task = (async () => {
          try {
            const current = snapshot.jobs.find(j => j.id === job.id);
            if (!current || current.state === 'Cancelled') return;
            const output = await transport.generate(job, fraction => { if (snapshot.jobs.find(j => j.id === job.id)?.state === 'Processing') patch(job.id, { progress: Math.max(0, Math.min(1, fraction)) }); });
            if (snapshot.jobs.find(j => j.id === job.id)?.state === 'Cancelled') { await transport.delete(job.cacheBase, output.path); return; }
            patch(job.id, { state: 'Completed', progress: 1, output, validity: 'valid', completedAt: new Date().toISOString() });
          } catch (error) { const cancelled = snapshot.jobs.find(j => j.id === job.id)?.state === 'Cancelled'; patch(job.id, { state: cancelled ? 'Cancelled' : 'Failed', error: cancelled ? null : String(error) }); }
          finally { active--; release?.(); await save().catch(() => undefined); await refreshStorage().catch(error => set({ warning: String(error) })); void pump(); }
        })();
        tasks.add(task); void task.finally(() => tasks.delete(task));
      }
    } catch (error) { set({ warning: String(error) }); } finally { pumping = false; }
  };
  const manager = {
    available: transport.available,
    get: () => snapshot,
    subscribe(fn: () => void) { listeners.add(fn); return () => { listeners.delete(fn); }; },
    load() { return loading ??= (async () => {
      await settings.load();
      try {
        const raw = await kv.read(catalogPath);
        const jobs = raw ? z.object({ version: z.literal(1), jobs: z.array(jobSchema) }).parse(JSON.parse(raw)).jobs : [];
        set({ jobs: jobs.map(j => j.state === 'Processing' || j.state === 'Queued' ? { ...j, state: 'Failed' as const, error: 'Generation was interrupted. Retry when ready.', progress: 0 } : { ...j, validity: 'unknown' as const }), writable: true });
        if (transport.available && transport.completed) {
          for (const job of snapshot.jobs.filter(j => j.state === 'Failed' && !j.output)) {
            const output = await transport.completed(job.cacheBase, job.id).catch(() => null);
            if (output) patch(job.id, { output, state: 'Completed', progress: 1, error: null, validity: 'unknown', completedAt: new Date().toISOString() });
          }
        }
        if (transport.available) { for (const cache of new Set(jobs.map(j => j.cacheBase))) await transport.recover(cache).catch(error => set({ warning: `Old proxy cache unavailable: ${String(error)}` })); await refreshStorage().catch(error => set({ warning: String(error) })); }
        if (jobs.some(j => j.state === 'Processing' || j.state === 'Queued') || snapshot.jobs.some((j, i) => j.state !== jobs[i]?.state)) await save();
      } catch (error) { set({ writable: false, warning: `Proxy catalog or storage could not be recovered: ${String(error)}. Original projects are unchanged.` }); }
      set({ ready: true });
    })(); },
    async enqueue(entry: Pick<MediaIndexEntry, 'key' | 'path' | 'name'>) {
      if (!snapshot.ready || !snapshot.writable || !settings.get().writable || !transport.available) throw new Error('Proxy generation needs the installed app and readable local storage.');
      if (snapshot.jobs.some(j => j.mediaKey === entry.key && (j.state === 'Queued' || j.state === 'Processing'))) return;
      const values = proxySettingsSchema.parse(settings.get().values);
      const job: ProxyJob = { id: crypto.randomUUID(), mediaKey: entry.key, originalPath: entry.path, name: entry.name, cacheBase: await base(), settings: values, state: 'Queued', progress: 0, error: null, createdAt: new Date().toISOString(), completedAt: null, output: null, validity: 'unknown' };
      set({ jobs: [...snapshot.jobs, job] }); await save(); void pump();
    },
    async cancel(id: string) { const job = snapshot.jobs.find(j => j.id === id); if (!job || !['Queued','Processing'].includes(job.state)) return; patch(id, { state: 'Cancelled', error: null }); if (job.state === 'Processing') await transport.cancel(id); await save(); },
    async retry(id: string) { const job = snapshot.jobs.find(j => j.id === id); if (!job || !['Failed','Cancelled'].includes(job.state)) return; await manager.enqueue({ key: job.mediaKey, path: job.originalPath, name: job.name }); },
    latest(key: string) { return [...snapshot.jobs].reverse().find(j => j.mediaKey === key && j.state === 'Completed' && j.output) ?? null; },
    async validate(job: ProxyJob): Promise<ProxyJob['validity']> {
      if (!job.output) return 'missing';
      let validity: ProxyJob['validity'];
      try {
        const original = await transport.inspect(job.originalPath);
        if (original.fingerprint !== job.output.source.fingerprint || encodingKey(job.settings) !== encodingKey(settings.get().values)) validity = 'outdated';
        else {
          try { const output = await transport.inspect(job.output.path); validity = output.videoCodec !== 'h264' || output.sizeBytes !== job.output.sizeBytes || !matchesTiming(original, output) || output.width !== job.output.width || output.height !== job.output.height ? 'incompatible' : 'valid'; }
          catch { validity = 'missing'; }
        }
      } catch { validity = 'outdated'; }
      patch(job.id, { validity }); await save(); return validity;
    },
    release(path: string) { protectedPaths.delete(path); },
    protect(path: string) { protectedPaths.add(path); return () => { protectedPaths.delete(path); }; },
    async delete(id: string) {
      if (!snapshot.writable) throw new Error('Proxy catalog is read-only. Files are not deleted.');
      const job = snapshot.jobs.find(j => j.id === id); if (!job) return;
      if (job.state === 'Processing' || job.state === 'Queued') throw new Error('Cancel the job before deleting it.');
      if (job.output) { if (protectedPaths.has(job.output.path)) throw new Error('Switch playback to Original before deleting this proxy.'); await transport.delete(job.cacheBase, job.output.path); }
      set({ jobs: snapshot.jobs.filter(j => j.id !== id) }); await save(); await refreshStorage();
    },
    async relink(oldKey: string, newKey: string, newPath: string) {
      if (!snapshot.jobs.some(j => j.mediaKey === oldKey)) return;
      if (!snapshot.writable) throw new Error('Proxy catalog is read-only. Relinking is stopped.');
      if (snapshot.jobs.some(j => j.mediaKey === oldKey && ['Queued','Processing'].includes(j.state))) throw new Error('Cancel proxy generation before relinking this source.');
      const source = await transport.inspect(newPath);
      set({ jobs: snapshot.jobs.map(j => j.mediaKey === oldKey ? { ...j, mediaKey: newKey, originalPath: newPath, validity: j.output?.source.fingerprint === source.fingerprint ? 'unknown' as const : 'outdated' as const } : j) }); await save();
    },
    async generateMissing(entries: readonly MediaIndexEntry[]) { for (const entry of entries) { const job = manager.latest(entry.key); if (!job || await manager.validate(job) !== 'valid') await manager.enqueue(entry); } },
    refreshStorage,
    resume() { void refreshStorage().then(() => pump()).catch(error => set({ warning: String(error) })); },
    async stop() { stopped = true; stopResources?.(); for (const job of snapshot.jobs.filter(j => ['Queued','Processing'].includes(j.state))) await manager.cancel(job.id); await Promise.allSettled([...tasks]); },
    url: transport.url,
  };
  const stopResources = resources?.subscribe(() => { if (!pumping && !stopped) void pump(); });
  return manager;
}
export type ProxyManager = ReturnType<typeof createProxyManager>;
