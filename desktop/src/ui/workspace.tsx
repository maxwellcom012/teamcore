import { useCallback, useEffect, useRef, useState } from 'react';
import type { KeyValueStore } from '../services/video/media-index';

/** The tab shown in the right-hand panel; part of the layout so each workspace opens on its own tab. */
export type PanelTab = 'library' | 'inspector' | 'effects' | 'settings' | 'export' | 'monitor';
export const PANEL_TABS: readonly PanelTab[] = ['library', 'inspector', 'effects', 'settings', 'export', 'monitor'];
export const PANEL_TAB_NAMES: Record<PanelTab, string> = { library: 'Library', inspector: 'Edit', effects: 'Effects', settings: 'Pitch', export: 'Export', monitor: 'Monitor' };

export interface WorkspaceLayout {
  media: boolean; inspector: boolean; timeline: boolean; tools: boolean; tagging: boolean; focus: boolean;
  mediaWidth: number; inspectorWidth: number; timelineHeight: number; panel: PanelTab;
}
export const DEFAULT_LAYOUT: WorkspaceLayout = { media: true, inspector: true, timeline: true, tools: true, tagging: true, focus: false, mediaWidth: 220, inspectorWidth: 300, timelineHeight: 240, panel: 'library' };

/** A workspace is a complete, separately remembered arrangement for one kind of analyst work. */
export type WorkspaceId = 'analysis' | 'tactical' | 'annotation' | 'performance';
export const WORKSPACE_IDS: readonly WorkspaceId[] = ['analysis', 'tactical', 'annotation', 'performance'];
export const WORKSPACE_NAMES: Record<WorkspaceId, string> = { analysis: 'Video Analysis', tactical: 'Tactical', annotation: 'Annotation', performance: 'Performance' };
export const WORKSPACE_HINTS: Record<WorkspaceId, string> = {
  analysis: 'Cut the match: media library, event buttons and the coding timeline.',
  tactical: 'Read the pitch and place formation, distance and zone graphics.',
  annotation: 'Draw on a clip: tools, the graphic inspector and its timing rows.',
  performance: 'Watch playback health: live monitor, proxies and a short timeline.',
};
const FACTORY: Record<WorkspaceId, Partial<WorkspaceLayout>> = {
  analysis: {},
  tactical: { media: false, tagging: false, tools: true, inspector: true, panel: 'settings', timelineHeight: 180 },
  annotation: { media: true, tagging: false, tools: true, inspector: true, panel: 'library', timelineHeight: 220 },
  performance: { media: true, tagging: false, tools: false, inspector: true, panel: 'monitor', timelineHeight: 200 },
};
export function factoryLayout(id: WorkspaceId): WorkspaceLayout { return { ...DEFAULT_LAYOUT, ...FACTORY[id] }; }
/** A workspace's factory arrangement; the widths the user dragged are kept. */
export function presetLayout(current: WorkspaceLayout, preset: WorkspaceId): WorkspaceLayout {
  return { ...factoryLayout(preset), mediaWidth: current.mediaWidth, inspectorWidth: current.inspectorWidth, focus: false };
}

export interface WorkspaceState { active: WorkspaceId; layouts: Record<WorkspaceId, WorkspaceLayout>; }
export function defaultWorkspace(): WorkspaceState {
  return { active: 'analysis', layouts: { analysis: factoryLayout('analysis'), tactical: factoryLayout('tactical'), annotation: factoryLayout('annotation'), performance: factoryLayout('performance') } };
}

function readLayout(parsed: unknown, base: WorkspaceLayout): WorkspaceLayout {
  const next = { ...base, focus: false };
  if (!parsed || typeof parsed !== 'object') return next;
  const saved = parsed as Record<string, unknown>;
  for (const key of ['media', 'inspector', 'timeline', 'tools', 'tagging'] as const) { const value = saved[key]; if (typeof value === 'boolean') next[key] = value; }
  for (const [key, min, max] of [['mediaWidth', 170, 480], ['inspectorWidth', 220, 500], ['timelineHeight', 120, 650]] as const) { const value = saved[key]; if (typeof value === 'number' && Number.isFinite(value)) next[key] = Math.min(max, Math.max(min, value)); }
  const panel = saved['panel'];
  if (typeof panel === 'string' && (PANEL_TABS as readonly string[]).includes(panel)) next.panel = panel as PanelTab;
  return next;
}
/** One saved arrangement (the format used before workspaces existed). Unknown or damaged values fall back to defaults. */
export function restoreLayout(raw: string | null, base: WorkspaceLayout = DEFAULT_LAYOUT): WorkspaceLayout {
  try { return readLayout(JSON.parse(raw ?? '{}'), base); } catch { return { ...base, focus: false }; }
}
/**
 * Reads the saved workspaces. A file written before Phase 4 holds one flat
 * arrangement: it becomes the Video Analysis workspace so nothing the user set is lost.
 */
export function restoreWorkspace(raw: string | null): WorkspaceState {
  const state = defaultWorkspace();
  try {
    const parsed = JSON.parse(raw ?? '{}') as Record<string, unknown> | null;
    if (!parsed || typeof parsed !== 'object') return state;
    if (parsed['version'] === 2 && parsed['layouts'] && typeof parsed['layouts'] === 'object') {
      const layouts = parsed['layouts'] as Record<string, unknown>;
      for (const id of WORKSPACE_IDS) state.layouts[id] = readLayout(layouts[id], factoryLayout(id));
      const active = parsed['active'];
      if (typeof active === 'string' && (WORKSPACE_IDS as readonly string[]).includes(active)) state.active = active as WorkspaceId;
    } else if (Object.keys(parsed).length) {
      // Before Phase 4 the inspector and tools were visible unless the user hid them.
      state.layouts.analysis = readLayout(parsed, { ...DEFAULT_LAYOUT, inspector: true, tools: true, timelineHeight: 275 });
    }
  } catch { /* damaged file: defaults */ }
  return state;
}
export function serializeWorkspace(state: WorkspaceState): string {
  const layouts = Object.fromEntries(WORKSPACE_IDS.map(id => [id, { ...state.layouts[id], focus: false }]));
  return JSON.stringify({ version: 2, active: state.active, layouts });
}

type LayoutUpdate = WorkspaceLayout | ((current: WorkspaceLayout) => WorkspaceLayout);
export function useWorkspace(kv: KeyValueStore, user: string, onError: (text: string) => void) {
  const [state, setState] = useState(defaultWorkspace);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let cancelled = false;
    void kv.read(`workspace/layout-${user}.json`).then(raw => { if (!cancelled) { setState(restoreWorkspace(raw)); setReady(true); } }).catch(() => { if (!cancelled) setReady(true); });
    return () => { cancelled = true; };
  }, [kv, user]);
  useEffect(() => { if (ready) void kv.write(`workspace/layout-${user}.json`, serializeWorkspace(state)).catch(() => onError('Your workspace layout could not be saved.')); }, [state, ready, kv, user]);
  const setLayout = useCallback((update: LayoutUpdate) => setState(current => ({ ...current, layouts: { ...current.layouts, [current.active]: typeof update === 'function' ? update(current.layouts[current.active]) : update } })), []);
  const switchTo = useCallback((id: WorkspaceId) => setState(current => ({ active: id, layouts: { ...current.layouts, [current.active]: { ...current.layouts[current.active], focus: false }, [id]: { ...current.layouts[id], focus: false } } })), []);
  const reset = useCallback(() => setState(current => ({ ...current, layouts: { ...current.layouts, [current.active]: factoryLayout(current.active) } })), []);
  return { layout: state.layouts[state.active], setLayout, active: state.active, switchTo, reset };
}
export function ResizeHandle({ label, value, min, max, vertical = false, reverse = false, initial, onChange }: { label: string; value: number; min: number; max: number; vertical?: boolean; reverse?: boolean; initial?: number; onChange: (n: number) => void }) {
  const drag = useRef<{ start: number; value: number } | null>(null);
  const clamp = (n: number) => Math.round(Math.min(max, Math.max(min, n)));
  return <div className={`workspace-splitter ${vertical ? 'horizontal' : ''}`} role="separator" tabIndex={0} aria-label={label} aria-orientation={vertical ? 'horizontal' : 'vertical'} aria-valuenow={Math.round(value)} aria-valuemin={min} aria-valuemax={max}
    onPointerDown={e => { if (e.button !== 0) return; e.preventDefault(); e.currentTarget.setPointerCapture(e.pointerId); drag.current = { start: vertical ? e.clientY : e.clientX, value }; }}
    onPointerMove={e => { const d = drag.current; if (d) onChange(clamp(d.value + ((vertical ? e.clientY : e.clientX) - d.start) * (reverse ? -1 : 1))); }}
    title={initial == null ? undefined : 'Drag to resize · double-click to reset'} onDoubleClick={() => { if (initial != null) onChange(initial); }}
    onPointerUp={() => { drag.current = null; }} onPointerCancel={() => { drag.current = null; }}
    onKeyDown={e => { if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'].includes(e.key)) return; e.preventDefault(); onChange(e.key === 'Home' ? min : e.key === 'End' ? max : clamp(value + (['ArrowLeft', 'ArrowUp'].includes(e.key) ? -10 : 10) * (reverse ? -1 : 1))); }} />;
}
export const PANEL_NAMES = { media: 'Media library', inspector: 'Side panel', timeline: 'Coding timeline', tools: 'Drawing tools', tagging: 'Tagging board' } as const;
/** One click per workspace; each remembers its own panels and sizes. */
export function WorkspaceTabs({ active, onSwitch }: { active: WorkspaceId; onSwitch: (id: WorkspaceId) => void }) {
  return <div className="workspace-tabs" role="tablist" aria-label="Workspaces">{WORKSPACE_IDS.map((id, index) => <button type="button" role="tab" key={id} aria-selected={active === id} className={active === id ? 'active' : ''} title={`${WORKSPACE_HINTS[id]} (Ctrl+${index + 1})`} onClick={() => onSwitch(id)}>{WORKSPACE_NAMES[id]}</button>)}</div>;
}
export function WorkspaceControls({ layout, onLayout, onReset }: { layout: WorkspaceLayout; onLayout: (next: WorkspaceLayout) => void; onReset: () => void }) {
  const ref = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const outside = (e: PointerEvent) => { if (ref.current?.open && !ref.current.contains(e.target as Node)) ref.current.open = false; };
    window.addEventListener('pointerdown', outside, true);
    return () => window.removeEventListener('pointerdown', outside, true);
  }, []);
  return <details className="workspace-chooser" ref={ref}><summary aria-label="Panels" title="Show or hide panels in this workspace">Panels</summary><div className="workspace-options">
    {(['media', 'inspector', 'timeline', 'tools', 'tagging'] as const).map(key => <label key={key}><input type="checkbox" checked={layout[key]} onChange={e => onLayout({ ...layout, [key]: e.target.checked, focus: false })} /> {PANEL_NAMES[key]}</label>)}
    <button type="button" onClick={() => { onReset(); if (ref.current) ref.current.open = false; }}>Restore this workspace</button>
  </div></details>;
}
