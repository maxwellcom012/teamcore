import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
export interface MenuTarget { region: 'video' | 'graphic' | 'clip' | 'timeline' | 'media' | 'panels'; id?: string; x: number; y: number; }
export interface MenuAction { label: string; run: () => void; disabled?: boolean; danger?: boolean; }
export function blocksReload(key: string, control: boolean, meta: boolean): boolean { return key === 'F5' || ((control || meta) && key.toLowerCase() === 'r'); }
export function useDesktopGuard() {
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (blocksReload(e.key, e.ctrlKey, e.metaKey)) { e.preventDefault(); e.stopImmediatePropagation(); } };
    const context = (e: MouseEvent) => e.preventDefault();
    window.addEventListener('keydown', key, true); window.addEventListener('contextmenu', context, true);
    return () => { window.removeEventListener('keydown', key, true); window.removeEventListener('contextmenu', context, true); };
  }, []);
}
export function ContextMenu({ target, actions, onClose }: { target: MenuTarget | null; actions: MenuAction[]; onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState({ x: 0, y: 0 });
  const previousFocus = useRef<HTMLElement | null>(null);
  useLayoutEffect(() => {
    if (!target || !ref.current) return;
    previousFocus.current = document.activeElement as HTMLElement | null;
    const r = ref.current.getBoundingClientRect();
    setAt({ x: Math.max(8, Math.min(target.x, window.innerWidth - r.width - 8)), y: Math.max(8, Math.min(target.y, window.innerHeight - r.height - 8)) });
    ref.current.querySelector<HTMLButtonElement>('button:not(:disabled)')?.focus();
    return () => previousFocus.current?.focus();
  }, [target]);
  useEffect(() => {
    if (!target) return;
    const outside = (e: PointerEvent) => { if (!ref.current?.contains(e.target as Node)) onClose(); };
    const key = (e: KeyboardEvent) => {
      e.stopImmediatePropagation();
      if (e.key === 'Escape' || e.key === 'Tab') { e.preventDefault(); onClose(); return; }
      const buttons = Array.from(ref.current?.querySelectorAll<HTMLButtonElement>('button:not(:disabled)') ?? []);
      if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) return;
      e.preventDefault();
      const current = buttons.indexOf(document.activeElement as HTMLButtonElement);
      const next = e.key === 'Home' ? 0 : e.key === 'End' ? buttons.length - 1 : (current + (e.key === 'ArrowDown' ? 1 : -1) + buttons.length) % buttons.length;
      buttons[next]?.focus();
    };
    window.addEventListener('pointerdown', outside); window.addEventListener('keydown', key, true);
    const close = () => onClose(); window.addEventListener('resize', close);
    return () => { window.removeEventListener('pointerdown', outside); window.removeEventListener('keydown', key, true); window.removeEventListener('resize', close); };
  }, [target, onClose]);
  if (!target) return null;
  const heading = { video: 'Video monitor', graphic: 'Graphic', clip: 'Tagged clip', timeline: 'Coding timeline', media: 'Media library', panels: 'Workspace' }[target.region];
  const host = document.fullscreenElement ?? document.body;
  return createPortal(<div className="studio-context-menu" ref={ref} role="menu" aria-label={`${heading} menu`} style={{ left: at.x, top: at.y }} onContextMenu={e => e.preventDefault()}>
    <div className="context-heading">{heading}</div>
    {actions.map((a, i) => <button type="button" role="menuitem" key={`${i}-${a.label}`} className={a.danger ? 'danger' : ''} disabled={a.disabled} onClick={() => { onClose(); a.run(); }}>{a.label}</button>)}
  </div>, host);
}
