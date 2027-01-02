import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import type { ClipFolder } from "../services/export/clip-library";
import { formatClock } from "../core/video/timecode";
import { patchButton, removeButton, TAG_COLORS, type ActiveTag, type TagBoard, type TagButton } from "../services/tagging/board";
import { StudioIcon } from "./studio-icon";

const HEADER = 34;

/**
 * Floating tagging board. Normal mode: a press starts recording an event, a
 * second press ends it. Edit mode: buttons can be dragged anywhere on the
 * board, resized, recoloured, renamed and given a key.
 */
export function TaggingBoard({
  board, onBoard, folders, active, now, counts, disabled, onPress, onAdd,
}: {
  board: TagBoard;
  onBoard: (board: TagBoard) => void;
  folders: readonly ClipFolder[];
  active: readonly ActiveTag[];
  /** Playhead, to show how long each event has been recording. */
  now: number;
  /** Saved clips per folder id. */
  counts: Readonly<Record<string, number>>;
  disabled: boolean;
  onPress: (button: TagButton) => void;
  onAdd: () => void;
}) {
  const [editing, setEditing] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const drag = useRef<{ kind: "panel" | "panel-size" | "move" | "size"; id?: string; px: number; py: number; x: number; y: number; w: number; h: number } | null>(null);
  const picked = editing ? board.buttons.find((b) => b.id === selected) ?? null : null;

  // First open: the top-right corner of the monitor, clear of the centre of the picture. The user's own position is kept afterwards.
  useEffect(() => {
    if (board.panel.x >= 0 && board.panel.y >= 0) return;
    const monitor = document.querySelector('[aria-label="Video monitor"]')?.getBoundingClientRect();
    onBoard({ ...board, panel: { ...board.panel, x: Math.max(monitor?.left ?? 8, (monitor?.right ?? window.innerWidth) - board.panel.width - 12), y: (monitor?.top ?? 64) + 12 } });
  }, [board, onBoard]);

  const begin = (event: ReactPointerEvent<HTMLElement>, kind: "panel" | "panel-size" | "move" | "size", button?: TagButton) => {
    event.preventDefault();
    event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);
    const from = button ?? { x: board.panel.x, y: board.panel.y, w: board.panel.width, h: board.panel.height };
    drag.current = { kind, id: button?.id, px: event.clientX, py: event.clientY, x: from.x, y: from.y, w: from.w, h: from.h };
    if (button) setSelected(button.id);
  };
  const move = (event: ReactPointerEvent<HTMLElement>) => {
    const d = drag.current;
    if (!d) return;
    const dx = event.clientX - d.px, dy = event.clientY - d.py;
    if (d.kind === "panel") {
      onBoard({ ...board, panel: { ...board.panel, x: Math.min(window.innerWidth - 60, Math.max(0, d.x + dx)), y: Math.min(window.innerHeight - HEADER, Math.max(0, d.y + dy)) } });
    } else if (d.kind === "panel-size") {
      onBoard({ ...board, panel: { ...board.panel, width: Math.max(220, d.w + dx), height: Math.max(HEADER + 60, d.h + dy) } });
    } else if (d.id) {
      onBoard(patchButton(board, d.id, d.kind === "move" ? { x: d.x + dx, y: d.y + dy } : { w: d.w + dx, h: d.h + dy }));
    }
  };
  const end = () => { drag.current = null; };

  // Keep the title bar reachable after changing display size/fullscreen.
  useEffect(() => {
    const resize = () => {
      if (board.panel.x < 0) return;
      const x = Math.max(0, Math.min(board.panel.x, window.innerWidth - Math.min(board.panel.width, window.innerWidth)));
      const y = Math.max(0, Math.min(board.panel.y, window.innerHeight - (board.collapsed ? HEADER : board.panel.height + (picked ? 96 : 0)) - 36));
      if (x !== board.panel.x || y !== board.panel.y) onBoard({ ...board, panel: { ...board.panel, x, y } });
    };
    resize();
    window.addEventListener("resize", resize);
    return () => window.removeEventListener("resize", resize);
  }, [board, onBoard, picked]);

  const recording = active.length > 0;
  const { panel } = board;
  if (panel.x < 0) return null;
  return (
    <section
      data-context="panels" className={`tag-board ${editing ? "editing" : ""} ${recording ? "recording" : ""}`}
      aria-label="Tagging board"
      style={{ left: panel.x, top: panel.y, width: panel.width, height: board.collapsed ? HEADER : panel.height + (picked ? 96 : 0) }}
    >
      <header className="tag-board-head" onPointerDown={(e) => begin(e, "panel")} onPointerMove={move} onPointerUp={end} onPointerCancel={end}>
        <StudioIcon name="board" size={14} />
        <span className="section-title">TAGGING BOARD</span>
        {recording && <span className="rec-chip"><span className="rec-dot" />REC {active.length}</span>}
        <span className="spacer" />
        {editing && <button type="button" onPointerDown={(e) => e.stopPropagation()} onClick={onAdd}>+ Button</button>}
        <button type="button" aria-pressed={editing} className={editing ? "active" : ""} disabled={recording} onPointerDown={(e) => e.stopPropagation()} onClick={() => { setEditing(!editing); setSelected(null); }}>{editing ? "Done" : "Edit"}</button>
        <button type="button" aria-label={board.collapsed ? "Show tagging board" : "Hide tagging board"} onPointerDown={(e) => e.stopPropagation()} onClick={() => onBoard({ ...board, collapsed: !board.collapsed })}>{board.collapsed ? "▴" : "▾"}</button>
      </header>
      {!board.collapsed && (
        <div className="tag-canvas" style={{ height: panel.height - HEADER }}>
          {board.buttons.map((button) => {
            const tag = active.find((t) => t.buttonId === button.id);
            return (
              <button
                key={button.id}
                type="button"
                className={`tag-button ${tag ? "live" : ""} ${picked?.id === button.id ? "picked" : ""}`}
                aria-pressed={!!tag}
                aria-label={tag ? `Stop recording ${button.label}` : editing ? `Edit ${button.label}` : `Record ${button.label}`}
                disabled={disabled && !editing}
                style={{ left: button.x, top: button.y, width: button.w, height: button.h, borderRadius: button.shape === "circle" ? "50%" : button.shape === "pill" ? "999px" : "7px", ["--tag" as string]: button.color }}
                onClick={() => (editing ? setSelected(button.id) : onPress(button))}
                onPointerDown={editing ? (e) => begin(e, "move", button) : undefined}
                onPointerMove={editing ? move : undefined}
                onPointerUp={editing ? end : undefined}
                onPointerCancel={editing ? end : undefined}
              >
                <span className="tag-label">{tag && <span className="rec-dot" />}{button.label}</span>
                <span className="tag-meta">
                  {tag ? `REC ${formatClock(Math.max(0, now - tag.start))}` : `${counts[button.folderId] ?? 0} clips`}
                  {button.hotkey && <kbd>{button.hotkey.toUpperCase()}</kbd>}
                </span>
                {editing && <span className="tag-size" aria-hidden="true" onPointerDown={(e) => begin(e, "size", button)} onPointerMove={move} onPointerUp={end} onPointerCancel={end} />}
              </button>
            );
          })}
          {!board.buttons.length && <p className="hint tag-empty">No buttons yet. Choose Edit, then + Button.</p>}
          {!editing && !recording && board.buttons.length > 0 && <p className="tag-help">Press a button to start an event. Press it again or Space to end it. Esc discards.</p>}
        </div>
      )}
      {picked && !board.collapsed && (
        <div className="tag-editor">
          <label>Name<input aria-label="Button name" value={picked.label} onChange={(e) => onBoard(patchButton(board, picked.id, { label: e.target.value }))} /></label>
          <label>Key<input aria-label="Button key" value={picked.hotkey.toUpperCase()} maxLength={1} onChange={(e) => onBoard(patchButton(board, picked.id, { hotkey: e.target.value }))} /></label>
          <label>Before (s)<input aria-label="Seconds before" type="number" min={0} max={30} step={1} value={picked.lead} onChange={(e) => onBoard(patchButton(board, picked.id, { lead: Number(e.target.value) || 0 }))} /></label>
          <label>After (s)<input aria-label="Seconds after" type="number" min={0} max={30} step={1} value={picked.lag} onChange={(e) => onBoard(patchButton(board, picked.id, { lag: Number(e.target.value) || 0 }))} /></label>
          <label className="wide">Folder<select aria-label="Button folder" value={picked.folderId} onChange={(e) => onBoard(patchButton(board, picked.id, { folderId: e.target.value }))}>
            {!folders.some((f) => f.id === picked.folderId) && <option value={picked.folderId}>{picked.label} (new)</option>}
            {folders.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
          </select></label>
          <div className="tag-colors">
            <select aria-label="Button shape" value={picked.shape ?? "rectangle"} onChange={(e) => onBoard(patchButton(board, picked.id, { shape: e.target.value as "rectangle" | "pill" | "circle" }))}><option value="rectangle">Rectangle</option><option value="pill">Pill</option><option value="circle">Circle</option></select>
            {TAG_COLORS.map((c) => <button key={c} type="button" aria-label={`Button colour ${c}`} className={`swatch ${picked.color === c ? "active" : ""}`} style={{ background: c }} onClick={() => onBoard(patchButton(board, picked.id, { color: c }))} />)}
            <button type="button" className="ghost" aria-label={`Delete button ${picked.label}`} onClick={() => { onBoard(removeButton(board, picked.id)); setSelected(null); }}>Delete</button>
          </div>
        </div>
      )}
      {!board.collapsed && <span className="tag-board-size" aria-hidden="true" onPointerDown={(e) => begin(e, "panel-size")} onPointerMove={move} onPointerUp={end} onPointerCancel={end} />}
    </section>
  );
}
