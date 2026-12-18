import type { VideoEngine } from "../core/contracts";
import type { EditorStore } from "../editor/document";
import { useEditorState } from "../editor/editor-stage";
import { formatClock } from "../core/video/timecode";
import { sequenceDuration } from "../services/export/sequence";
import type { ClipFolder, LibraryClip } from "../services/export/clip-library";
import { Timeline, useVideoState } from "./player";
import { StudioIcon } from "./studio-icon";

export function EditTimeline({ engine, editor, start, end, onStart, onEnd, clips, folders, folderId, onFolder, onSave, onMove, onUntick, onOpen, disabled }: {
  engine: VideoEngine; editor: EditorStore; start: number; end: number;
  onStart: (n: number) => void; onEnd: (n: number) => void;
  clips: readonly LibraryClip[]; folders: readonly ClipFolder[]; folderId: string; onFolder: (id: string) => void; onSave: () => void;
  onMove: (id: string, direction: -1 | 1) => void; onUntick: (id: string) => void; onOpen: (clip: LibraryClip) => void; disabled: boolean;
}) {
  const video = useVideoState(engine.store);
  const { scene } = useEditorState(editor);
  const duration = video.durationSeconds;
  const selectedDuration = end - start;
  return <section className="edit-timeline" aria-label="Edit timeline">
    <div className="timeline-heading"><span className="section-title">EDIT TIMELINE</span><span className="muted">Mark IN with [ and OUT with ]</span><span className="spacer" /><span className="save-clip"><span className="muted">{formatClock(start)} → {formatClock(end)}</span><select aria-label="Save to folder" value={folderId} disabled={!video.file || disabled} onChange={e => onFolder(e.target.value)}>{folders.map(f => <option key={f.id} value={f.id}>{f.name}</option>)}</select><button className="small-action" disabled={!video.file || disabled || !folders.length} onClick={onSave}>+ Save clip</button></span></div>
    <Timeline engine={engine} />
    <div className="range-lane"><span className="lane-name">SOURCE</span><div className="range-visual">
      <div className="range-fill" style={{ left: `${duration ? start / duration * 100 : 0}%`, width: `${duration ? Math.max(0, selectedDuration) / duration * 100 : 0}%` }}><StudioIcon name="film" size={12} /><span>{video.file?.name ?? "No source"}</span></div>
      <div className="trim-controls"><label>IN <span>{formatClock(start)}</span><input aria-label="Trim start" type="range" min="0" max={duration} step="0.01" value={start} disabled={!video.file || disabled} onChange={e => onStart(Number(e.target.value))} /></label><label>OUT <span>{formatClock(end)}</span><input aria-label="Trim end" type="range" min="0" max={duration} step="0.01" value={end} disabled={!video.file || disabled} onChange={e => onEnd(Number(e.target.value))} /></label></div>
    </div></div>
    <div className="annotation-lane"><span className="lane-name">GRAPHICS</span><div className="annotation-track">{scene.annotations.length ? scene.annotations.map(a => <button key={a.id} disabled={disabled} title={a.name} aria-label={`Select ${a.name}`} className={`annotation-block ${a.hidden ? "dim" : ""}`} style={{ left: `${duration ? a.startFrame / video.frameRate / duration * 100 : 0}%`, width: `${duration ? Math.max(1, Math.min(duration, (a.endFrame ?? duration * video.frameRate) / video.frameRate) - a.startFrame / video.frameRate) / duration * 100 : 100}%`, borderColor: a.style.stroke }} onClick={() => editor.select([a.id])}>{a.name}</button>) : <span className="muted">Draw on the video to add graphics</span>}</div></div>
    <div className="sequence-lane"><span className="lane-name">EXPORT</span><div className="clip-strip">{clips.length ? <>{clips.map((c, i) => <div className="timeline-clip" key={c.id}><button className="clip-jump" disabled={disabled} title="Open this clip" onClick={() => onOpen(c)}><strong>{String(i + 1).padStart(2, "0")} · {c.name}</strong><small>{formatClock(c.start)} → {formatClock(c.end)}</small></button><div className="clip-actions"><button disabled={disabled || i === 0} aria-label={`Move clip ${i + 1} earlier`} onClick={() => onMove(c.id, -1)}>←</button><button disabled={disabled || i === clips.length - 1} aria-label={`Move clip ${i + 1} later`} onClick={() => onMove(c.id, 1)}>→</button><button disabled={disabled} aria-label={`Leave clip ${i + 1} out of the export`} onClick={() => onUntick(c.id)}>×</button></div></div>)}<span className="muted strip-total">{clips.length} clips · {formatClock(sequenceDuration(clips))}</span></> : <span className="sequence-empty">Mark IN and OUT, choose a folder and save the clip. Ticked clips export in this order.</span>}</div></div>
  </section>;
}