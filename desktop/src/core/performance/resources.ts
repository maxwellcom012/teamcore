import type { Pressure } from './decision';
export type ResourceKind = 'proxy' | 'thumbnail' | 'waveform' | 'metadata' | 'processing' | 'ai';
export interface ResourcePolicy { pressure: Pressure; adaptive: boolean; playing: boolean; exclusive: boolean; concurrency: number; playbackPriority: boolean; logicalCores: number | null; availableBytes: number | null }
export interface ResourceSnapshot { policy: ResourcePolicy; active: Record<ResourceKind, number>; waiting: number; reason: string }
const empty = (): Record<ResourceKind, number> => ({ proxy: 0, thumbnail: 0, waveform: 0, metadata: 0, processing: 0, ai: 0 });
export function resourceLimit(p: ResourcePolicy) {
  if (p.exclusive || (p.adaptive && p.pressure === 'critical')) return 0;
  if (p.adaptive && (p.pressure === 'pressured' || (p.playing && p.playbackPriority))) return 0;
  // Unknown resources use one worker. Allocation scales with measured resources, not a device tier.
  const cpu = p.logicalCores === null ? 1 : Math.max(1, Math.floor((p.logicalCores - (p.playing ? 2 : 1)) / 4));
  const memory = p.availableBytes === null ? 1 : Math.max(1, Math.floor(p.availableBytes / (1024 ** 3)));
  return Math.min(p.concurrency, cpu, memory);
}
/** Shared admission permits, not a replacement durable job queue. Proxy jobs stay in ProxyManager. */
export function createResourceScheduler() {
  let policy: ResourcePolicy = { pressure: 'unknown', adaptive: true, playing: false, exclusive: false, concurrency: 1, playbackPriority: true, logicalCores: null, availableBytes: null };
  const active = empty(); const listeners = new Set<() => void>();
  const pending: Array<{ kind: ResourceKind; signal?: AbortSignal; start: (release: () => void) => void; reject: (error: Error) => void }> = [];
  let snapshot: ResourceSnapshot;
  const total = () => Object.values(active).reduce((a, b) => a + b, 0);
  const reason = () => policy.exclusive ? 'Export/import owns processing resources' : policy.adaptive && policy.pressure === 'critical' ? 'Critical memory pressure: new background work deferred' : policy.adaptive && policy.pressure === 'pressured' ? 'Resource pressure: new background work deferred' : policy.playing && policy.playbackPriority && policy.adaptive ? 'Playback priority: new background work deferred' : 'Background admission available';
  const emit = () => { snapshot = { policy, active: { ...active }, waiting: pending.length, reason: reason() }; listeners.forEach(fn => fn()); };
  const acquire = (kind: ResourceKind) => { active[kind]++; emit(); let released = false; return () => { if (released) return; released = true; active[kind]--; emit(); drain(); }; };
  const allowed = (kind: ResourceKind) => kind === 'metadata' ? !policy.exclusive && active.metadata === 0 && total() === 0 && !(policy.adaptive && policy.pressure === 'critical') : total() < resourceLimit(policy);
  const drain = () => { for (let i = 0; i < pending.length;) { const job = pending[i]!; if (job.signal?.aborted) { pending.splice(i, 1); job.reject(new Error('Task cancelled before admission')); continue; } if (!allowed(job.kind)) { i++; continue; } pending.splice(i, 1); job.start(acquire(job.kind)); } emit(); };
  emit();
  return {
    get: () => snapshot!, subscribe(fn: () => void) { listeners.add(fn); return () => { listeners.delete(fn); }; },
    update(patch: Partial<ResourcePolicy>) { policy = { ...policy, ...patch }; emit(); drain(); },
    tryAcquire(kind: ResourceKind): (() => void) | null { return allowed(kind) ? acquire(kind) : null; },
    run<T>(kind: ResourceKind, work: () => Promise<T>, signal?: AbortSignal): Promise<T> { return new Promise((resolve, reject) => { const abort = () => { drain(); }; signal?.addEventListener('abort', abort, { once: true }); pending.push({ kind, ...(signal ? { signal } : {}), reject: e => { signal?.removeEventListener('abort', abort); reject(e); }, start: release => { signal?.removeEventListener('abort', abort); Promise.resolve().then(work).then(resolve, reject).finally(release); } }); drain(); }); },
  };
}
export type ResourceScheduler = ReturnType<typeof createResourceScheduler>;
