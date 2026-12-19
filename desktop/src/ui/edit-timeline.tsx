import { useState } from "react";
import type { VideoEngine } from "../core/contracts";
import type { EditorStore } from "../editor/document";
import { useEditorState } from "../editor/editor-stage";
import { formatClock } from "../core/video/timecode";
import { sequenceDuration } from "../services/export/sequence";
import type { ClipLibrary, LibraryClip } from "../services/export/clip-library";
import type { ActiveTag, TagBoard } from "../services/tagging/board";
import { Timeline, useVideoState } from "./player";

const SPANS = [["Fit", 0], ["20 min", 1200], ["5 min", 300], ["1 min", 60]] as const;

export function EditTimeline({ engine, editor, start, end, library, board, activeTags, activeClip, ticked, folderId, onFolder, onSave, onMove, onUntick, onOpen, disabled }: {
  engine: VideoEngine; editor: EditorStore; start: number; end: number;
  library: ClipLibrary; board: TagBoard; activeTags: readonly ActiveTag[]; activeClip: string | null;
  ticked: readonly LibraryClip[]; folderId: string; onFolder: (id: string) => void; onSave: () => void;
  onMove: (id: string, direction: -1 | 1) => void; onUntick: (id: string) => void; onOpen: (clip: LibraryClip) => void; disabled: boolean;
}) {
  const video = useVideoState(engine.store);
  const { scene } = useEditorState(editor);
  const [span, setSpan] = useState(0);
  const duration = video.durationSeconds;
  // A zoomed view shows one page of the match and turns the page with the playhead.
  const windowStart = span > 0 && duration > span ? Math.min(Math.floor(video.currentTime / span) * span, Math.max(0, duration - span)) : 0;
  const windowLength = span > 0 && duration > span ? span : Math.max(duration, 0.001);
  const left = (t: number) => `${Math.min(100, Math.max(0, ((t - windowStart) / windowLength) * 100))}%`;
  const width = (from: number, to: number) => `${Math.max(0, (Math.min(to, windowStart + windowLength) - Math.max(from, windowStart)) / windowLength * 100)}%`;
  const inView = (from: number, to: number) => to > windowStart && from < windowStart + windowLength;
  const here = library.clips.filter((c) => c.file.path === video.file?.path);
  const colorOf = (id: string) => board.buttons.find((b) => b.folderId === id)?.color ?? "var(--accent)";
  const rows = library.folders.filter((f) => board.buttons.some((b) => b.folderId === f.id) || here.some((c) => c.folderId === f.id));
  const open = library.clips.find((c) => c.id === activeClip);

  return <section className="edit-timeline" aria-label="Edit timeline">
    <div className="timeline-heading">
      <span className="section-title">EVENT TIMELINE</span>
      <span className="muted">{open ? `${open.name} open · [ and ] move its start and end` : "Tag events with the board, or mark IN [ and OUT ]"}</span>
      <span className="spacer" />
      <span className="zoom-choice" role="radiogroup" aria-label="Timeline zoom">{SPANS.map(([label, value]) => <button key={label} type="button" role="radio" aria-checked={span === value} className={span === value ? "active" : ""} onClick={() => setSpan(value)}>{label}</button>)}</span>
      <span className="save-clip"><span className="muted">{formatClock(start)} → {formatClock(end)}</span><select aria-label="Save to folder" value={folderId} disabled={!video.file || disabled} onChange={e => onFolder(e.target.value)}>{library.folders.map(f => <option key={f.id} value={f.id}>{f.name}</option>)}</select><button className="small-action" disabled={!video.file || disabled || !library.folders.length} onClick={onSave}>+ Save clip</button></span>
    </div>
    <Timeline engine={engine} />
    <div className="code-rows" aria-label="Events by folder">
      {rows.map((folder) => {
        const clips = here.filter((c) => c.folderId === folder.id);
        const live = activeTags.filter((t) => board.buttons.find((b) => b.id === t.buttonId)?.folderId === folder.id);
        return <div className="code-row" key={folder.id} style={{ ["--tag" as string]: colorOf(folder.id) }}>
          <span className="code-name" title={folder.name}><i />{folder.name}<b>{clips.length}</b></span>
          <div className="code-track" onPointerDown={(e) => { if (e.target !== e.currentTarget || disabled) return; const r = e.currentTarget.getBoundingClientRect(); void engine.seek(windowStart + ((e.clientX - r.left) / r.width) * windowLength); }}>
            {clips.filter((c) => inView(c.start, c.end)).map((c) => <button key={c.id} type="button" disabled={disabled} className={`code-block ${c.id === activeClip ? "active" : ""}`} title={`${c.name} · ${formatClock(c.start)} → ${formatClock(c.end)}`} aria-label={`Open ${c.name}`} style={{ left: left(c.start), width: width(c.start, c.end) }} onClick={() => onOpen(c)} />)}
            {live.map((t) => <span key={t.buttonId} className="code-block live" style={{ left: left(t.start), width: width(t.start, Math.max(t.start, video.currentTime)) }} />)}
            <span className="code-head" style={{ left: left(video.currentTime) }} />
          </div>
        </div>;
      })}
      {!rows.length && <p className="sequence-empty">Open a video and press a button on the tagging board to record an event.</p>}
    </div>
    <div className="annotation-lane"><span className="lane-name">GRAPHICS</span><div className="annotation-track">{scene.annotations.length ? scene.annotations.filter((a) => inView(a.startFrame / video.frameRate, a.endFrame == null ? duration : (a.endFrame + 1) / video.frameRate)).map(a => <button key={a.id} disabled={disabled} title={a.name} aria-label={`Select ${a.name}`} className={`annotation-block ${a.hidden ? "dim" : ""}`} style={{ left: left(a.startFrame / video.frameRate), width: width(a.startFrame / video.frameRate, a.endFrame == null ? duration : (a.endFrame + 1) / video.frameRate), borderColor: a.style.stroke }} onClick={() => editor.select([a.id])}>{a.name}</button>) : <span className="muted">Draw on the video to add graphics</span>}</div></div>
    <div className="sequence-lane"><span className="lane-name">EXPORT</span><div className="clip-strip">{ticked.length ? <>{ticked.map((c, i) => <div className="timeline-clip" key={c.id}><button className="clip-jump" disabled={disabled} title="Open this clip" onClick={() => onOpen(c)}><strong>{String(i + 1).padStart(2, "0")} · {c.name}</strong><small>{formatClock(c.start)} → {formatClock(c.end)}</small></button><div className="clip-actions"><button disabled={disabled || i === 0} aria-label={`Move clip ${i + 1} earlier`} onClick={() => onMove(c.id, -1)}>←</button><button disabled={disabled || i === ticked.length - 1} aria-label={`Move clip ${i + 1} later`} onClick={() => onMove(c.id, 1)}>→</button><button disabled={disabled} aria-label={`Leave clip ${i + 1} out of the export`} onClick={() => onUntick(c.id)}>×</button></div></div>)}<span className="muted strip-total">{ticked.length} clips · {formatClock(sequenceDuration(ticked))}</span></> : <span className="sequence-empty">Ticked clips export in this order.</span>}</div></div>
  </section>;
}
