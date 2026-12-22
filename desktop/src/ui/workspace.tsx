import { useEffect, useRef, useState } from 'react';
import type { KeyValueStore } from '../services/video/media-index';

export interface WorkspaceLayout {
  media: boolean; inspector: boolean; timeline: boolean; tools: boolean; tagging: boolean; focus: boolean;
  mediaWidth: number; inspectorWidth: number; timelineHeight: number;
}
export const DEFAULT_LAYOUT: WorkspaceLayout = { media: true, inspector: true, timeline: true, tools: true, tagging: true, focus: false, mediaWidth: 240, inspectorWidth: 280, timelineHeight: 275 };
export function restoreLayout(raw: string | null): WorkspaceLayout {
  try {
    const parsed = JSON.parse(raw ?? '{}');
    const next = { ...DEFAULT_LAYOUT };
    for (const key of ['media', 'inspector', 'timeline', 'tools', 'tagging'] as const) if (typeof parsed[key] === 'boolean') next[key] = parsed[key];
    for (const [key, min, max] of [['mediaWidth', 170, 480], ['inspectorWidth', 220, 500], ['timelineHeight', 120, 650]] as const) if (Number.isFinite(parsed[key])) next[key] = Math.min(max, Math.max(min, parsed[key]));
    return next;
  } catch { return { ...DEFAULT_LAYOUT }; }
}
export function useWorkspace(kv: KeyValueStore, user: string, onError: (text: string) => void) {
  const [layout, setLayout] = useState(DEFAULT_LAYOUT);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let cancelled = false;
    void kv.read(`workspace/layout-${user}.json`).then(raw => { if (!cancelled) { setLayout(restoreLayout(raw)); setReady(true); } }).catch(() => { if (!cancelled) setReady(true); });
    return () => { cancelled = true; };
  }, [kv, user]);
  useEffect(() => { if (ready) void kv.write(`workspace/layout-${user}.json`, JSON.stringify({ ...layout, focus: false })).catch(() => onError('Your workspace layout could not be saved.')); }, [layout, ready, kv, user]);
  return { layout, setLayout };
}
export function ResizeHandle({ label, value, min, max, vertical = false, reverse = false, onChange }: { label: string; value: number; min: number; max: number; vertical?: boolean; reverse?: boolean; onChange: (n: number) => void }) {
  const drag = useRef<{ start: number; value: number } | null>(null);
  const clamp = (n: number) => Math.round(Math.min(max, Math.max(min, n)));
  return <div className={`workspace-splitter ${vertical ? 'horizontal' : ''}`} role="separator" tabIndex={0} aria-label={label} aria-orientation={vertical ? 'horizontal' : 'vertical'} aria-valuenow={Math.round(value)} aria-valuemin={min} aria-valuemax={max}
    onPointerDown={e => { if (e.button !== 0) return; e.preventDefault(); e.currentTarget.setPointerCapture(e.pointerId); drag.current = { start: vertical ? e.clientY : e.clientX, value }; }}
    onPointerMove={e => { const d = drag.current; if (d) onChange(clamp(d.value + ((vertical ? e.clientY : e.clientX) - d.start) * (reverse ? -1 : 1))); }}
    onPointerUp={() => { drag.current = null; }} onPointerCancel={() => { drag.current = null; }}
    onKeyDown={e => { if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'].includes(e.key)) return; e.preventDefault(); onChange(e.key === 'Home' ? min : e.key === 'End' ? max : clamp(value + (['ArrowLeft', 'ArrowUp'].includes(e.key) ? -10 : 10) * (reverse ? -1 : 1))); }} />;
}
export function WorkspaceControls({ layout, onLayout }: { layout: WorkspaceLayout; onLayout: (next: WorkspaceLayout) => void }) {
  return <details className="workspace-chooser"><summary>Workspace</summary><div className="workspace-options">
    {(['media', 'inspector', 'timeline', 'tools', 'tagging'] as const).map(key => <label key={key}><input type="checkbox" checked={layout[key]} onChange={e => onLayout({ ...layout, [key]: e.target.checked, focus: false })} /> {({ media: 'Media library', inspector: 'Inspector', timeline: 'Coding timeline', tools: 'Drawing tools', tagging: 'Tagging board' })[key]}</label>)}
    <button type="button" onClick={() => onLayout({ ...DEFAULT_LAYOUT })}>Reset workspace</button>
  </div></details>;
}
