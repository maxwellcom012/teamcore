import { useEffect, useMemo, useRef, useState } from "react";
import { SHORTCUT_GROUPS, shortcutCatalogue, shortcutConflicts } from "../core/shortcuts/registry";

/** Read-only list of every shortcut, from the central catalogue. */
export function ShortcutList({ tagButtons, query = "" }: { tagButtons: ReadonlyArray<{ label: string; hotkey: string }>; query?: string }) {
  const catalogue = useMemo(shortcutCatalogue, []);
  const conflicts = useMemo(() => shortcutConflicts(catalogue, tagButtons), [catalogue, tagButtons]);
  const needle = query.trim().toLowerCase();
  const shown = catalogue.filter(entry => !needle || entry.label.toLowerCase().includes(needle) || entry.keys.toLowerCase().includes(needle));
  return <>
    {conflicts.length > 0 && <div className="settings-note shortcut-conflicts" role="status"><strong>{conflicts.length} key {conflicts.length === 1 ? "conflict" : "conflicts"}</strong>{conflicts.map(conflict => <p key={conflict.combo}><kbd>{conflict.combo.toUpperCase()}</kbd> {conflict.labels.join(" · ")}</p>)}<p>An event button's key runs first. Change the button's key on the tagging board (Edit).</p></div>}
    <div className="shortcut-groups">{SHORTCUT_GROUPS.map(group => { const entries = shown.filter(entry => entry.group === group); return entries.length ? <section key={group} aria-label={group}><h4>{group}</h4><dl>{entries.map(entry => <div key={entry.id}><dt>{entry.label}{entry.added && <span className="chip new">New</span>}</dt><dd><kbd>{entry.keys}</kbd></dd></div>)}</dl></section> : null; })}</div>
    {!shown.length && <p className="hint">No shortcut matches “{query}”.</p>}
  </>;
}

export function ShortcutSheet({ tagButtons, onClose }: { tagButtons: ReadonlyArray<{ label: string; hotkey: string }>; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [query, setQuery] = useState("");
  useEffect(() => { const el = dialog.current; const focus = document.activeElement as HTMLElement | null; el?.showModal(); return () => { el?.close(); focus?.focus(); }; }, []);
  return <dialog ref={dialog} className="shortcut-sheet" aria-label="Keyboard shortcuts" onCancel={e => { e.preventDefault(); onClose(); }} onPointerDown={e => { if (e.target === e.currentTarget) onClose(); }}>
    <header><h2>Keyboard shortcuts</h2><input type="search" aria-label="Search shortcuts" placeholder="Search actions or keys…" value={query} onChange={e => setQuery(e.target.value)} /><button type="button" aria-label="Close shortcuts" onClick={onClose}>×</button></header>
    <div className="shortcut-body"><ShortcutList tagButtons={tagButtons} query={query} /><p className="hint">Single keys do not run while you type in a field or a dialog is open. Keys cannot be remapped yet; event-button keys are edited on the tagging board.</p></div>
  </dialog>;
}
