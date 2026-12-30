import type { VideoEngine } from '../../core/contracts';
import type { HardwareProfile, HardwareEncoderValidation } from '../../core/contracts/hardware-profile';
import type { Logger } from '../../core/logger';
import type { ProxyManager } from '../../core/proxy/model';
import { mediaKey } from '../video/media-index';
import { INITIAL_DECISION, decide, type DecisionState } from '../../core/performance/decision';
import { effectiveProfile, PERFORMANCE_DEFAULTS, performanceSchema, type PerformanceSettingsStore } from '../../core/performance/settings';
import { createResourceScheduler } from '../../core/performance/resources';
import type { NativePerformance, NativeSample } from './native';
export interface PlaybackSample { fps: number | null; dropped: number | null; dropPercent: number | null; decodeMs: number | null; source: 'Original' | 'Proxy'; width: number; height: number; rate: number; playing: boolean }
export interface PerformanceSnapshot {
  settings: typeof PERFORMANCE_DEFAULTS; hardware: HardwareProfile | null; system: NativeSample | null;
  playback: PlaybackSample; decision: DecisionState; action: string; warning: string | null;
  sourceMode: 'original' | 'proxy' | 'auto'; sampling: boolean; decoderTests: readonly HardwareEncoderValidation[];
}
const blankPlayback = (): PlaybackSample => ({ fps: null, dropped: null, dropPercent: null, decodeMs: null, source: 'Original', width: 0, height: 0, rate: 1, playing: false });
export function createPerformanceManager(native: NativePerformance, logger: Logger) {
  const resources = createResourceScheduler();
  let snapshot: PerformanceSnapshot = { settings: { ...PERFORMANCE_DEFAULTS }, hardware: null, system: null, playback: blankPlayback(), decision: { ...INITIAL_DECISION }, action: 'Safe defaults; decoder controlled by WebView', warning: null, sourceMode: 'auto', sampling: false, decoderTests: [] };
  const listeners = new Set<() => void>();
  const emit = (patch: Partial<PerformanceSnapshot>) => { snapshot = { ...snapshot, ...patch }; listeners.forEach(fn => fn()); };
  let engine: VideoEngine | null = null; let proxies: ProxyManager | null = null; let blocked = () => false;
  let lastSource: object | null = null; let autoAdopted = false; let failedPath: string | null = null;
  let switching = false; let lastSwitch = -Infinity; let generation = 0; let nativeBusy = false;
  let timer: ReturnType<typeof setTimeout> | null = null; let running = false; let runEpoch = 0;
  let previous: { at: number; source: string; presented: number | null; total: number | null; dropped: number | null } | null = null;
  const policy = () => { const profile = effectiveProfile(snapshot.settings); resources.update({ pressure: snapshot.decision.pressure, adaptive: snapshot.settings.adaptive, playing: !!engine && (engine.store.get().playing || engine.store.get().switchingSource), concurrency: profile.concurrency, playbackPriority: snapshot.settings.backgroundPriority === 'playback', logicalCores: snapshot.system?.logicalCores ?? snapshot.hardware?.cpu.logicalCores ?? null, availableBytes: snapshot.system?.availableMemoryBytes ?? null }); };
  const playback = (now: number): PlaybackSample => {
    if (!engine) { previous = null; return blankPlayback(); }
    const state = engine.store.get(); const m = engine.playbackMetrics?.();
    const source = state.playbackFile?.path ?? state.file?.path ?? '';
    const previousSource = previous?.source === source ? previous : null;
    const elapsed = previousSource ? (now - previousSource.at) / 1000 : 0;
    const valid = elapsed > 0 && state.playing && !state.seeking && !state.switchingSource && !state.scrubbing;
    const delta = (value: number | null | undefined, old: number | null | undefined) => value != null && old != null && value >= old ? value - old : null;
    const frames = delta(m?.presented, previousSource?.presented); const total = delta(m?.total, previousSource?.total); const dropped = delta(m?.dropped, previousSource?.dropped);
    previous = { at: now, source, presented: m?.presented ?? null, total: m?.total ?? null, dropped: m?.dropped ?? null };
    return { fps: valid && frames !== null ? frames / elapsed : null, dropped: m?.dropped ?? null, dropPercent: valid && total !== null && total > 0 && dropped !== null ? 100 * dropped / total : null, decodeMs: m?.decodeMs ?? null, source: state.playbackFile ? 'Proxy' : 'Original', width: m?.width ?? state.width, height: m?.height ?? state.height, rate: state.rate, playing: state.playing };
  };
  const adopt = async (mode: PerformanceSnapshot['sourceMode'], automatic: boolean, now: number) => {
    if (!engine || !proxies || switching || blocked()) return;
    const state = engine.store.get();
    if (!state.file || state.status !== 'ready' || state.frozen || state.seeking || state.scrubbing || state.switchingSource) return;
    const original = state.file; const token = generation;
    let path: string | null = null;
    switching = true;
    try {
      let preview = null;
      if (mode !== 'original') {
        const job = proxies.latest(mediaKey(original));
        if (!job?.output || job.output.path === failedPath) { if (!automatic && mode === 'proxy') emit({ warning: 'No valid proxy available; original media remains in use.' }); return; }
        if (automatic) lastSwitch = now;
        if (await proxies.validate(job) !== 'valid') { if (!automatic) emit({ warning: 'Proxy is missing, outdated or incompatible; original remains authoritative.' }); return; }
        path = job.output.path;
        preview = { path, name: `${original.name} (proxy)`, sourceUrl: await proxies.url(path), sizeBytes: job.output.sizeBytes };
      }
      if (token !== generation || engine.store.get().file !== original || blocked()) return;
      const current = engine.store.get();
      if (current.playbackFile?.path === path || (!path && !current.playbackFile)) return;
      const release = path ? proxies.protect(path) : () => {};
      const result = await engine.switchSource(preview);
      if (token !== generation) { release(); return; }
      lastSwitch = now;
      if (result.ok) {
        if (current.playbackFile) proxies.release(current.playbackFile.path);
        autoAdopted = automatic && !!path;
        emit({ action: path ? `Preview switched to validated proxy (${snapshot.settings.profile}); original/export unchanged. A brief pause is possible.` : 'Original preview restored; timeline and analysis retained.', warning: null });
        logger.info('Performance preview source changed', { mode, automatic, source: path ? 'proxy' : 'original' });
      } else { release(); failedPath = path; emit({ warning: result.error.userMessage, action: 'Preview switch failed; engine restored original when available. Automatic retries suppressed for this source.' }); logger.warn('Performance preview switch failed', { message: result.error.userMessage }); }
    } catch (error) { failedPath = path; emit({ warning: `Preview optimization unavailable: ${String(error)}. Existing session is unchanged.` }); }
    finally { switching = false; }
  };
  const adapt = async (now: number) => {
    if (!engine || snapshot.sourceMode !== 'auto' || !snapshot.settings.adaptive || blocked() || now - lastSwitch < snapshot.settings.switchCooldownMs) return;
    const state = engine.store.get(); const profile = effectiveProfile(snapshot.settings);
    const stressed = snapshot.decision.pressure === 'pressured' || snapshot.decision.pressure === 'critical';
    const expensive = state.height >= 1080 || state.frameRate * state.rate > 30;
    if (!state.playbackFile && (stressed || (profile.preferProxy && ['performance','custom'].includes(snapshot.settings.profile) && expensive))) await adopt('auto', true, now);
    else if (state.playbackFile && autoAdopted && snapshot.decision.pressure === 'normal' && !profile.preferProxy) await adopt('original', true, now);
  };
  const manager = {
    resources, native: native.available, get: () => snapshot,
    subscribe(fn: () => void) { listeners.add(fn); return () => { listeners.delete(fn); }; },
    previewFps: () => snapshot.settings.adaptive && ['pressured','critical'].includes(snapshot.decision.pressure) ? Math.min(15, effectiveProfile(snapshot.settings).previewFps) : effectiveProfile(snapshot.settings).previewFps,
    thumbnailLimit: () => snapshot.decision.pressure === 'critical' && snapshot.settings.adaptive ? 16 : effectiveProfile(snapshot.settings).thumbnailEntries,
    configure(store: PerformanceSettingsStore) {
      const apply = () => { const checked = performanceSchema.safeParse(store.get().values); emit({ settings: checked.success ? checked.data : { ...PERFORMANCE_DEFAULTS }, warning: checked.success ? snapshot.warning : 'Invalid performance thresholds; safe defaults are in use.' }); policy(); };
      const stop = store.subscribe(apply); void store.load().then(apply); return stop;
    },
    attach(next: VideoEngine, queue: ProxyManager, isBlocked: () => boolean) {
      generation++; engine = next; proxies = queue; blocked = isBlocked;
      const stop = next.store.subscribe(state => { if (state.file !== lastSource) { if (lastSource && snapshot.sourceMode !== 'auto') emit({ sourceMode: 'auto' }); lastSource = state.file; previous = null; lastSwitch = -Infinity; autoAdopted = false; failedPath = null; generation++; } const p = resources.get().policy; if (p.playing !== (state.playing || state.switchingSource)) policy(); });
      policy(); return () => { generation++; stop(); engine = null; proxies = null; previous = null; policy(); };
    },
    setExclusive(value: boolean) { resources.update({ exclusive: value }); },
    async selectSource(mode: PerformanceSnapshot['sourceMode']) { generation++; emit({ sourceMode: mode, warning: null }); failedPath = null; await adopt(mode, false, Date.now()); },
    async scanHardware() { if (!native.available) { emit({ warning: 'Native hardware detection requires the installed app.' }); return; } try { const hardware = await resources.run('processing', () => native.hardware()); emit({ hardware }); policy(); } catch (e) { emit({ warning: `Hardware detection unavailable: ${String(e)}. Editing continues.` }); } },
    async testDecoder(acceleration: string) { const file = engine?.store.get().file; if (!file || !native.available) throw new Error('Open local media in the installed app first.'); const result = await resources.run('metadata', () => native.decoder(file.path, acceleration)); emit({ decoderTests: [...snapshot.decoderTests.filter(v => v.encoder !== acceleration), result] }); return result; },
    async sample(now = Date.now()) {
      if (nativeBusy) return;
      nativeBusy = true;
      try {
        let system: NativeSample | null = null; let warning = snapshot.warning;
        if (snapshot.settings.monitoring && native.available) { try { system = await native.sample(); } catch (error) { warning = 'Native monitoring unavailable; safe defaults and playback measurements remain active.'; logger.warn('Performance monitoring failed', { detail: String(error) }); } }
        const p = playback(now);
        const decision = snapshot.settings.adaptive ? decide(snapshot.decision, { cpuPercent: system?.cpuPercent ?? null, memoryPercent: system?.memoryPressurePercent ?? null, dropPercent: p.dropPercent }, snapshot.settings) : { ...INITIAL_DECISION };
        if (decision.pressure !== snapshot.decision.pressure) logger.info('Adaptive pressure state', { pressure: decision.pressure });
        emit({ system, playback: p, decision, sampling: true, warning }); policy();
        await adapt(now);
      } finally { nativeBusy = false; }
    },
    start() { if (running) return () => {}; running = true; const epoch = ++runEpoch; const tick = async () => { if (!running || epoch !== runEpoch) return; await manager.sample().catch(e => logger.warn('Adaptive tick failed safely', { detail: String(e) })); if (running && epoch === runEpoch) timer = setTimeout(() => void tick(), snapshot.settings.sampleMs); }; void tick(); return () => { running = false; runEpoch++; if (timer) clearTimeout(timer); timer = null; }; },
  };
  return manager;
}
export type PerformanceManager = ReturnType<typeof createPerformanceManager>;
