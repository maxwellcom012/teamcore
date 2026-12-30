import { useEffect, useState, useSyncExternalStore } from 'react';
import { PERFORMANCE_DEFAULTS, effectiveProfile, type PerformanceSettings, type PerformanceSettingsStore } from '../core/performance/settings';
import type { PerformanceManager } from '../services/performance/manager';
import type { ProxyManager } from '../core/proxy/model';
import { HardwareDetails } from './settings-center';
const percent = (n: number | null | undefined) => n == null ? 'Unavailable' : `${n.toFixed(1)}%`;
const memory = (n: number | null | undefined) => n == null ? 'Unavailable' : `${(n / 1024 ** 3).toFixed(2)} GiB`;
const cap = (text: string) => text ? text[0]!.toUpperCase() + text.slice(1) : text;
const number = (n: number | null | undefined, unit: string) => n == null ? 'Unavailable' : `${n.toFixed(1)}${unit}`;
export function PerformanceDashboard({ manager, proxies }: { manager: PerformanceManager; proxies: ProxyManager }) {
  const s = useSyncExternalStore(manager.subscribe, manager.get, manager.get);
  const r = useSyncExternalStore(manager.resources.subscribe, manager.resources.get, manager.resources.get);
  if (!s.settings.dashboard) return null;
  const active = Object.values(r.active).reduce((a, b) => a + b, 0);
  const queued = proxies.get().jobs.filter(j => j.state === 'Queued').length;
  return <details className="performance-dashboard" aria-label="Performance monitor"><summary><b>{s.settings.profile}</b><span>CPU {percent(s.system?.cpuPercent)}</span><span>RAM {percent(s.system?.memoryPressurePercent)}</span><span>{number(s.playback.fps, ' fps')}</span><span>{s.playback.source}</span><span>{s.decision.pressure}</span></summary><div className="performance-popover"><strong>Live performance · {s.settings.adaptive ? 'Adaptive' : 'Manual profiles'}</strong><p>System CPU: {percent(s.system?.cpuPercent)} · RAM free: {memory(s.system?.availableMemoryBytes)}</p><p>TeamCore CPU: {percent(s.system?.appCpuPercent)} · Memory: {memory(s.system?.appMemoryBytes)}</p><p>GPU usage: Unavailable · Decoder: WebView managed, identity unavailable</p><p>Playback: {number(s.playback.fps, ' fps')} · Dropped: {s.playback.dropped ?? 'Unavailable'} · Decode: {number(s.playback.decodeMs, ' ms')}</p><p>{s.playback.width} × {s.playback.height} · {s.playback.rate}× · {s.playback.source}</p><p>{active} active background tasks · {queued + r.waiting} deferred/queued</p><p>Proxy cache: {memory(proxies.get().storage?.usedBytes)}</p><p>{r.reason}. Running FFmpeg jobs finish; new work waits.</p><p>{s.action}</p>{s.warning && <p role="status">{s.warning}</p>}</div></details>;
}
/** Pinned live monitor for the Performance workspace. Mounted, and therefore subscribed, only while its tab is shown. */
export function PerformanceMonitor({ manager, proxies, onSettings }: { manager: PerformanceManager; proxies: ProxyManager; onSettings: () => void }) {
  const s = useSyncExternalStore(manager.subscribe, manager.get, manager.get);
  const r = useSyncExternalStore(manager.resources.subscribe, manager.resources.get, manager.resources.get);
  const p = useSyncExternalStore(proxies.subscribe, proxies.get, proxies.get);
  const active = Object.values(r.active).reduce((a, b) => a + b, 0);
  const row = (label: string, value: string, tone = '') => <div className={`metric ${tone}`}><span>{label}</span><strong>{value}</strong></div>;
  return <div className="performance-monitor" aria-label="Live performance">
    <div className="panel-heading"><span>Live performance</span><span className={`status-chip ${s.decision.pressure === 'normal' ? 'ready' : s.decision.pressure === 'unknown' ? 'none' : 'failed'}`}>{s.decision.pressure}</span></div>
    <h4>Playback</h4>
    <div className="metric-grid">{row('Frame rate', number(s.playback.fps, ' fps'))}{row('Dropped frames', s.playback.dropped == null ? 'Unavailable' : String(s.playback.dropped))}{row('Picture', s.playback.width ? `${s.playback.width} × ${s.playback.height}` : '—')}{row('Source', cap(s.playback.source))}{row('Speed', `${s.playback.rate}×`)}{row('Decode per frame', number(s.playback.decodeMs, ' ms'))}</div>
    <h4>This computer</h4>
    <div className="metric-grid">{row('CPU', percent(s.system?.cpuPercent))}{row('Memory in use', percent(s.system?.memoryPressurePercent))}{row('Memory free', memory(s.system?.availableMemoryBytes))}{row('GPU usage', 'Unavailable')}</div>
    <h4>TeamCore Studio</h4>
    <div className="metric-grid">{row('CPU', percent(s.system?.appCpuPercent))}{row('Memory', memory(s.system?.appMemoryBytes))}{row('Background tasks', `${active} running, ${r.waiting} waiting`)}{row('Proxy cache', memory(p.storage?.usedBytes))}</div>
    <h4>Manager</h4>
    <div className="metric-grid">{row('Profile', cap(s.settings.profile))}{row('Adaptive', s.settings.adaptive ? 'On' : 'Off')}{row('Source mode', s.sourceMode === 'auto' ? 'Automatic' : `${cap(s.sourceMode)} (manual)`)}</div>
    <p className="hint">{s.action}</p><p className="hint">{r.reason}.</p>
    {!manager.native && <p className="settings-note">System and application measurements need the installed Windows program. Playback values are measured here.</p>}
    {s.warning && <p className="settings-note" role="status">{s.warning}</p>}
    <button type="button" className="wide-action" onClick={onSettings}>Performance &amp; Hardware settings</button>
  </div>;
}
export function PerformancePreferences({ store, manager }: { store: PerformanceSettingsStore; manager: PerformanceManager }) {
  const saved = useSyncExternalStore(store.subscribe, store.get, store.get);
  const state = useSyncExternalStore(manager.subscribe, manager.get, manager.get);
  const [draft, setDraft] = useState(saved.values); const [busy, setBusy] = useState(false); const [message, setMessage] = useState('');
  const [decode, setDecode] = useState('none');
  useEffect(() => setDraft(saved.values), [saved.values]);
  const profile = effectiveProfile(draft);
  const act = async (work: () => Promise<unknown>) => { setBusy(true); setMessage(''); try { await work(); } catch (error) { setMessage(String(error)); } finally { setBusy(false); } };
  const check = (key: 'adaptive' | 'monitoring' | 'dashboard' | 'preferProxy', label: string) => <label className="settings-check"><input type="checkbox" checked={draft[key]} onChange={e => setDraft({ ...draft, [key]: e.target.checked })} />{label}</label>;
  const field = (key: keyof PerformanceSettings, label: string, min: number, max: number) => <label className="field">{label}<input aria-label={label} type="number" min={min} max={max} value={draft[key] as number} onChange={e => setDraft({ ...draft, [key]: e.target.valueAsNumber })} /></label>;
  return <>
    <p className="hint">Performance preferences have a separate Apply. Original media, saved annotations and export quality never change.</p>
    <label className="field">Performance profile<select aria-label="Performance profile" value={draft.profile} onChange={e => setDraft({ ...draft, profile: e.target.value as typeof draft.profile })}><option value="performance">Performance</option><option value="balanced">Balanced (recommended)</option><option value="quality">Quality</option><option value="custom">Custom</option></select></label>
    <div className="settings-note">{draft.profile === 'custom' ? 'Manual limits' : 'Profile-managed limits'}: up to {profile.concurrency} background workers, {profile.previewFps} fps drawing-preview notifications, {profile.thumbnailEntries} thumbnail cache entries. {profile.preferProxy ? 'Proxy preference enabled; adaptation requires Automatic source mode.' : 'Original preferred in stable conditions; validated proxy allowed under pressure.'} These are ceilings, not measured device throughput.</div>
    {check('adaptive', 'Enable adaptive resource management')}{check('monitoring', 'Measure native system and application resources')}{check('dashboard', 'Show compact performance monitor')}
    {field('sampleMs', 'Monitoring interval (ms)', 1000, 10000)}
    <label className="field">Background priority<select aria-label="Background priority" value={draft.backgroundPriority} onChange={e => setDraft({ ...draft, backgroundPriority: e.target.value as typeof draft.backgroundPriority })}><option value="playback">Playback first (defer new background work)</option><option value="balanced">Allow background work during stable playback</option></select></label>
    {draft.profile === 'custom' && <>{field('customConcurrency', 'Custom background workers', 1, 2)}{field('previewFps', 'Custom drawing preview FPS', 10, 60)}{field('thumbnailEntries', 'Thumbnail cache entries', 16, 512)}{check('preferProxy', 'Prefer valid proxy in Automatic mode')}</>}
    <details><summary>Adaptive thresholds and recovery</summary><p className="hint">CPU/RAM/drop percentages; sustained samples prevent rapid changes. Missing measurements never count as zero.</p>{field('cpuHigh','CPU pressure threshold (%)',50,100)}{field('cpuLow','CPU recovery threshold (%)',10,95)}{field('memoryHigh','RAM pressure threshold (%)',50,99)}{field('memoryLow','RAM recovery threshold (%)',10,95)}{field('dropHigh','Dropped frame pressure (%)',1,50)}{field('dropLow','Dropped frame recovery (%)',0,20)}{field('enterSamples','Pressure samples',1,10)}{field('recoverSamples','Recovery samples',2,20)}{field('switchCooldownMs','Source switch cooldown (ms)',5000,120000)}</details>
    <div className="row"><button type="button" onClick={() => setDraft({ ...PERFORMANCE_DEFAULTS })}>Restore performance defaults</button><button type="button" onClick={() => setDraft(saved.values)}>Cancel performance changes</button><button type="button" className="primary" disabled={busy || !saved.ready || !saved.writable} onClick={() => void act(async () => { await store.apply(draft); setMessage('Performance preferences applied and saved locally.'); })}>Apply performance settings</button></div>
    <h4>Measured resources</h4><dl className="settings-details"><dt>System CPU / RAM pressure</dt><dd>{percent(state.system?.cpuPercent)} / {percent(state.system?.memoryPressurePercent)}</dd><dt>System available RAM</dt><dd>{memory(state.system?.availableMemoryBytes)}</dd><dt>TeamCore CPU / memory</dt><dd>{percent(state.system?.appCpuPercent)} / {memory(state.system?.appMemoryBytes)}</dd><dt>Application scope</dt><dd>{state.system?.appScope ?? 'Native process-tree metrics unavailable in browser preview'}</dd><dt>Native sample cost</dt><dd>{number(state.system?.sampleCostMs,' ms')}</dd><dt>GPU utilization / live VRAM</dt><dd>Unavailable — not inferred from adapter capacity</dd><dt>Playback FPS / dropped</dt><dd>{number(state.playback.fps,' fps')} / {state.playback.dropped ?? 'Unavailable'}</dd><dt>Decoder processing per frame</dt><dd>{number(state.playback.decodeMs,' ms')} (compositor metadata where supported)</dd><dt>Current decoder</dt><dd>WebView managed — identity and manual selection unavailable</dd></dl>
    <p className="settings-note">Hardware acceleration in use by the playback element cannot be certified here. FFmpeg encoder probes do not establish WebView decoder use. Preview notification limits do not reduce source resolution. No forced decoder or hardware-switch controls are offered.</p>
    <button type="button" disabled={busy || !manager.native} onClick={() => void act(() => manager.scanHardware())}>Detect hardware</button>
    {!manager.native && <p className="hint">Native metrics and capability probes require the installed Windows application. Pause playback to admit diagnostic probes when playback priority is enabled.</p>}
    {state.hardware && <HardwareDetails profile={state.hardware} />}
    <h4>FFmpeg decoder test (diagnostics only)</h4><p className="hint">Reads at most 30 frames from the open local video to a null output. No media is saved or uploaded. Does not select the playback decoder.</p><label className="field">Decode path<select aria-label="FFmpeg decode path" value={decode} disabled={!manager.native} onChange={e => setDecode(e.target.value)}>{['none','d3d11va','dxva2','qsv','cuda'].map(value => <option key={value} value={value}>{value === 'none' ? 'Software (none)' : value}</option>)}</select></label><button type="button" disabled={busy || !manager.native} onClick={() => void act(() => manager.testDecoder(decode))}>Test local FFmpeg decoder</button>
    {state.decoderTests.map(v => <details key={v.encoder}><summary>{v.encoder}: {v.status === 'operational' ? 'Tested successfully (not in use by preview)' : 'Failed / unavailable'}</summary><p>{v.test}</p><pre>{v.detail}</pre></details>)}
    <p className="hint">Waveform production and AI workloads are not implemented. Resource admission interfaces are reserved; no functional feature is claimed for those producers.</p>
    {(saved.warning || message || state.warning) && <p role="status">{message || saved.warning || state.warning}</p>}
  </>;
}
