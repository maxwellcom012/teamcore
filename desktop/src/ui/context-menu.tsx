import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { StudioIcon } from './studio-icon';

export interface MenuTarget { region: 'video' | 'graphic' | 'clip' | 'timeline' | 'media' | 'panels' | 'source' | 'folder' | 'tools'; id?: string; x: number; y: number; }
type IconName = Parameters<typeof StudioIcon>[0]['name'];
export interface MenuItem { label: string; run: () => void; disabled?: boolean; danger?: boolean; hint?: string; icon?: IconName; checked?: boolean; }
export interface MenuSeparator { separator: true; }
export interface MenuSwatches { swatches: readonly string[]; label: string; current?: string; disabled?: boolean; pick: (color: string) => void; }
export type MenuAction = MenuItem | MenuSeparator | MenuSwatches;

/** Drops separators that would open, close or double up the menu. */
export function tidyMenu(actions: readonly MenuAction[]): MenuAction[] {
  const out: MenuAction[] = [];
  for (const action of actions) {
    if ('separator' in action && (!out.length || 'separator' in out[out.length - 1]!)) continue;
    out.push(action);
  }
  while (out.length && 'separator' in out[out.length - 1]!) out.pop();
  return out;
}

export function blocksReload(key: string, control: boolean, meta: boolean): boolean { return key === 'F5' || ((control || meta) && key.toLowerCase() === 'r'); }
/**
 * Keys that belong to a web browser, not to this program: reload, print, find,
 * view source, page zoom, back/forward. Typing and the studio's own shortcuts pass.
 */
export function blocksBrowserKey(key: string, control: boolean, meta: boolean, alt = false): boolean {
  if (blocksReload(key, control, meta)) return true;
  const k = key.toLowerCase();
  if (k === 'f3' || k === 'f7' || k === 'browserback' || k === 'browserforward' || k === 'browserrefresh') return true;
  if (alt && (k === 'arrowleft' || k === 'arrowright')) return true;
  return (control || meta) && ['p', 'f', 'g', 'u', 'j', 'h', 'o', '+', '=', '-', '_', '0'].includes(k);
}
export function useDesktopGuard() {
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (blocksBrowserKey(e.key, e.ctrlKey, e.metaKey, e.altKey)) { e.preventDefault(); if (blocksReload(e.key, e.ctrlKey, e.metaKey)) e.stopImmediatePropagation(); } };
    const context = (e: MouseEvent) => e.preventDefault();
    // Ctrl + wheel would zoom the whole window like a web page.
    const wheel = (e: WheelEvent) => { if (e.ctrlKey || e.metaKey) e.preventDefault(); };
    // A file let go on the window must never replace the program with that file.
    const drag = (e: DragEvent) => e.preventDefault();
    // Pictures and links must not be dragged out like on a web page.
    const dragStart = (e: DragEvent) => e.preventDefault();
    // Middle-click must not start browser auto-scroll or open links.
    const aux = (e: MouseEvent) => { if (e.button === 1) e.preventDefault(); };
    window.addEventListener('keydown', key, true); window.addEventListener('contextmenu', context, true);
    window.addEventListener('wheel', wheel, { capture: true, passive: false });
    window.addEventListener('dragover', drag); window.addEventListener('drop', drag); window.addEventListener('dragstart', dragStart, true);
    window.addEventListener('auxclick', aux, true);
    return () => {
      window.removeEventListener('keydown', key, true); window.removeEventListener('contextmenu', context, true);
      window.removeEventListener('wheel', wheel, { capture: true });
      window.removeEventListener('dragover', drag); window.removeEventListener('drop', drag); window.removeEventListener('dragstart', dragStart, true);
      window.removeEventListener('auxclick', aux, true);
    };
  }, []);
}

const HEADINGS: Record<MenuTarget['region'], string> = { video: 'Video monitor', graphic: 'Graphic', clip: 'Clip', timeline: 'Timeline', media: 'Media library', panels: 'Workspace', source: 'Match video', folder: 'Clip folder', tools: 'Drawing tools' };

export function ContextMenu({ target, title, actions, onClose }: { target: MenuTarget | null; title?: string; actions: MenuAction[]; onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState({ x: 0, y: 0 });
  const previousFocus = useRef<HTMLElement | null>(null);
  useLayoutEffect(() => {
    if (!target || !ref.current) return;
    previousFocus.current = document.activeElement as HTMLElement | null;
    const r = ref.current.getBoundingClientRect();
    setAt({ x: Math.max(8, Math.min(target.x, window.innerWidth - r.width - 8)), y: Math.max(8, Math.min(target.y, window.innerHeight - r.height - 8)) });
    ref.current.querySelector<HTMLButtonElement>('button[role="menuitem"]:not(:disabled), button[role="menuitemcheckbox"]:not(:disabled)')?.focus();
    return () => previousFocus.current?.focus();
  }, [target]);
  useEffect(() => {
    if (!target) return;
    const outside = (e: PointerEvent) => { if (!ref.current?.contains(e.target as Node)) onClose(); };
    const key = (e: KeyboardEvent) => {
      e.stopImmediatePropagation();
      if (e.key === 'Escape' || e.key === 'Tab') { e.preventDefault(); onClose(); return; }
      const buttons = Array.from(ref.current?.querySelectorAll<HTMLButtonElement>('button:not(:disabled)') ?? []);
      if (!['ArrowDown', 'ArrowUp', 'ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) return;
      e.preventDefault();
      const current = buttons.indexOf(document.activeElement as HTMLButtonElement);
      const back = e.key === 'ArrowUp' || e.key === 'ArrowLeft';
      const next = e.key === 'Home' ? 0 : e.key === 'End' ? buttons.length - 1 : (current + (back ? -1 : 1) + buttons.length) % buttons.length;
      buttons[next]?.focus();
    };
    window.addEventListener('pointerdown', outside, true); window.addEventListener('keydown', key, true);
    const close = () => onClose(); window.addEventListener('resize', close); window.addEventListener('blur', close);
    return () => { window.removeEventListener('pointerdown', outside, true); window.removeEventListener('keydown', key, true); window.removeEventListener('resize', close); window.removeEventListener('blur', close); };
  }, [target, onClose]);
  if (!target) return null;
  const host = document.fullscreenElement ?? document.body;
  const items = tidyMenu(actions);
  return createPortal(<div className="studio-context-menu" ref={ref} role="menu" aria-label={`${HEADINGS[target.region]} menu`} style={{ left: at.x, top: at.y }} onContextMenu={e => e.preventDefault()}>
    <div className="context-heading"><span>{HEADINGS[target.region]}</span>{title && <strong>{title}</strong>}</div>
    {items.map((a, i) => {
      if ('separator' in a) return <div className="context-separator" role="separator" key={`s${i}`} />;
      if ('swatches' in a) return <div className="context-swatches" role="group" aria-label={a.label} key={`w${i}`}>
        {a.swatches.map(color => <button type="button" role="menuitemradio" aria-checked={a.current === color} aria-label={`${a.label} ${color}`} key={color} disabled={a.disabled} className={a.current === color ? 'current' : ''} style={{ background: color }} onClick={() => { onClose(); a.pick(color); }} />)}
      </div>;
      return <button type="button" role={a.checked == null ? 'menuitem' : 'menuitemcheckbox'} aria-checked={a.checked} key={`${i}-${a.label}`} className={a.danger ? 'danger' : ''} disabled={a.disabled} onClick={() => { onClose(); a.run(); }}>
        <span className="context-icon">{a.checked ? '✓' : a.icon ? <StudioIcon name={a.icon} size={14} /> : null}</span>
        <span className="context-label">{a.label}</span>
        {a.hint && <kbd>{a.hint}</kbd>}
      </button>;
    })}
  </div>, host);
}

/** A question the program asks before something that cannot be undone. */
export interface Confirmation { title: string; text: string; action: string; run: () => void; }
export function ConfirmDialog({ ask, onClose }: { ask: Confirmation | null; onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!ask) return;
    ref.current?.querySelector<HTMLButtonElement>('button.cancel')?.focus();
    const key = (e: KeyboardEvent) => { e.stopImmediatePropagation(); if (e.key === 'Escape') { e.preventDefault(); onClose(); } };
    window.addEventListener('keydown', key, true);
    return () => window.removeEventListener('keydown', key, true);
  }, [ask, onClose]);
  if (!ask) return null;
  return createPortal(<div className="studio-confirm-back" onPointerDown={e => { if (e.target === e.currentTarget) onClose(); }}>
    <div className="studio-confirm" ref={ref} role="alertdialog" aria-modal="true" aria-label={ask.title}>
      <h2>{ask.title}</h2><p>{ask.text}</p>
      <div className="row"><button type="button" className="cancel" onClick={onClose}>Cancel</button><button type="button" className="danger-action" onClick={() => { onClose(); ask.run(); }}>{ask.action}</button></div>
    </div>
  </div>, document.fullscreenElement ?? document.body);
}
