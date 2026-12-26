import { useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import type { VideoEngine } from "../core/contracts";
import { update, type EditorStore } from "../editor/document";
import type { Annotation } from "../core/contracts/telestration-engine";
import { useHold, type HoldStore } from "../editor/hold";
import { patchPause, pausesOf, retimed } from "../editor/timing";
import { ClipThumb } from "./clip-thumb";
import { useEditorState } from "../editor/editor-stage";
import { formatClock } from "../core/video/timecode";
import { periodRanges } from "../core/video/periods";
import { sequenceDuration } from "../services/export/sequence";
import type { ClipLibrary, LibraryClip } from "../services/export/clip-library";
import type { ActiveTag, TagBoard } from "../services/tagging/board";
import { clipNumbers, dragRange, rulerTicks, timelineWindow, type DragMode, type TimeWindow } from "../services/tagging/coding-timeline";
import { useVideoState } from "./player";

const SPANS = [["Fit", 0], ["20 min", 1200], ["5 min", 300], ["1 min", 60]] as const;
const DRAG_START_PX = 3;

interface BlockDrag {
  readonly clip: LibraryClip;
  readonly mode: DragMode;
  readonly pointerX: number;
  readonly secondsPerPixel: number;
  moved: boolean;
}

/**
 * Coding timeline: one coloured track per event, a numbered block per clip.
 * A block opens its clip on click; dragging its edges or body retimes it.
 */
export function EditTimeline({ engine, editor, hold, onAddPause, start, end, library, board, activeTags, activeClip, ticked, folderId, onFolder, onSave, onMove, onUntick, onOpen, onRetime, onPlace, disabled }: {
  engine: VideoEngine; editor: EditorStore; hold: HoldStore; onAddPause: () => void; start: number; end: number;
  library: ClipLibrary; board: TagBoard; activeTags: readonly ActiveTag[]; activeClip: string | null;
  ticked: readonly LibraryClip[]; folderId: string; onFolder: (id: string) => void; onSave: () => void;
  onMove: (id: string, direction: -1 | 1) => void; onUntick: (id: string) => void; onOpen: (clip: LibraryClip) => void;
  onPlace: (id: string, target: string, after: boolean) => void;
  onRetime: (id: string, range: { start: number; end: number }) => void; disabled: boolean;
}) {
  const video = useVideoState(engine.store);
  const { scene, selection } = useEditorState(editor);
  const held = useHold(hold);
  const [span, setSpan] = useState(0);
  const fps = video.frameRate > 0 ? video.frameRate : 30;
  const pauses = pausesOf(scene);
  // A graphic's block or a pause block being dragged.
  const [graphicPreview, setGraphicPreview] = useState<{ id: string; start: number; end: number } | null>(null);
  const graphicDrag = useRef<{ id: string; pause: boolean; mode: DragMode; pointerX: number; secondsPerPixel: number; start: number; end: number; moved: boolean } | null>(null);
  // While a block or the ruler is dragged the page must not turn under the pointer.
  const [heldView, setHeld] = useState<TimeWindow | null>(null);
  const [preview, setPreview] = useState<{ id: string; start: number; end: number } | null>(null);
  const drag = useRef<BlockDrag | null>(null);
  const skipClick = useRef(false);
  const scrubbing = useRef<TimeWindow | null>(null);

  const duration = video.durationSeconds;
  const ready = !!video.file && !disabled;
  const openClip = library.clips.find((c) => c.id === activeClip && c.file.path === video.file?.path);
  // "Clip" shows only the open clip, so its graphics and pauses are easy to place.
  const view = heldView ?? (span === -1 && openClip ? { start: Math.max(0, openClip.start - 0.5), length: Math.min(duration, openClip.end + 0.5) - Math.max(0, openClip.start - 0.5) } : timelineWindow(duration, Math.max(0, span), video.currentTime));
  const viewEnd = view.start + view.length;
  const left = (t: number) => `${Math.min(100, Math.max(0, ((t - view.start) / view.length) * 100))}%`;
  const width = (from: number, to: number) => `${Math.max(0, ((Math.min(to, viewEnd) - Math.max(from, view.start)) / view.length) * 100)}%`;
  const inView = (from: number, to: number) => to > view.start && from < viewEnd;
  const paged = view.length < duration - 0.001;

  const here = library.clips.filter((c) => c.file.path === video.file?.path);
  const colorOf = (id: string) => board.buttons.find((b) => b.folderId === id)?.color ?? "var(--accent)";
  const rows = library.folders.filter((f) => board.buttons.some((b) => b.folderId === f.id) || here.some((c) => c.folderId === f.id));
  const open = library.clips.find((c) => c.id === activeClip && !c.slide);

  const timeAt = (event: ReactPointerEvent<HTMLElement>, within: TimeWindow) => {
    const rect = event.currentTarget.getBoundingClientRect();
    const f = Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width));
    // Stay just inside the page so scrubbing to its right edge does not turn it.
    return Math.min(within.start + f * within.length, within.start + within.length - 0.01);
  };

  const rulerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!ready) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    scrubbing.current = view;
    setHeld(view);
    engine.scrub(timeAt(event, view));
  };
  const rulerMove = (event: ReactPointerEvent<HTMLDivElement>) => { if (scrubbing.current) engine.scrub(timeAt(event, scrubbing.current)); };
  const rulerUp = () => { if (!scrubbing.current) return; scrubbing.current = null; setHeld(null); void engine.endScrub(); };

  const blockDown = (event: ReactPointerEvent<HTMLButtonElement>, clip: LibraryClip) => {
    if (!ready || event.button !== 0) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const track = event.currentTarget.parentElement?.getBoundingClientRect();
    if (!track || track.width <= 0) return;
    const x = event.clientX - rect.left;
    const grip = Math.min(7, rect.width * 0.3);
    const mode: DragMode = x < grip ? "start" : x > rect.width - grip ? "end" : "move";
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = { clip, mode, pointerX: event.clientX, secondsPerPixel: view.length / track.width, moved: false };
  };
  const blockMove = (event: ReactPointerEvent<HTMLButtonElement>) => {
    const d = drag.current;
    if (!d) return;
    const pixels = event.clientX - d.pointerX;
    if (!d.moved && Math.abs(pixels) < DRAG_START_PX) return;
    if (!d.moved) { d.moved = true; setHeld(view); }
    const next = dragRange(d.clip, d.mode, pixels * d.secondsPerPixel, duration);
    setPreview({ id: d.clip.id, ...next });
    // Show the frame under the edge being moved.
    engine.scrub(d.mode === "end" ? next.end : next.start);
  };
  const blockUp = (commit: boolean) => {
    const d = drag.current;
    drag.current = null;
    if (!d?.moved) return;
    skipClick.current = true;
    const next = preview;
    setPreview(null);
    setHeld(null);
    void engine.endScrub();
    if (commit && next && next.id === d.clip.id && (next.start !== d.clip.start || next.end !== d.clip.end)) onRetime(d.clip.id, { start: next.start, end: next.end });
  };

  const graphicDown = (event: ReactPointerEvent<HTMLButtonElement>, id: string, from: number, to: number, pause = false) => {
    if (!ready || event.button !== 0) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const track = event.currentTarget.parentElement?.getBoundingClientRect();
    if (!track || track.width <= 0) return;
    const x = event.clientX - rect.left;
    const grip = Math.min(7, rect.width * 0.3);
    const mode: DragMode = pause ? "move" : x < grip ? "start" : x > rect.width - grip ? "end" : "move";
    event.currentTarget.setPointerCapture(event.pointerId);
    graphicDrag.current = { id, pause, mode, pointerX: event.clientX, secondsPerPixel: view.length / track.width, start: from, end: to, moved: false };
    if (!pause) editor.select([id]);
  };
  const graphicMove = (event: ReactPointerEvent<HTMLButtonElement>) => {
    const d = graphicDrag.current;
    if (!d) return;
    const pixels = event.clientX - d.pointerX;
    if (!d.moved && Math.abs(pixels) < DRAG_START_PX) return;
    if (!d.moved) { d.moved = true; setHeld(view); }
    const next = dragRange({ start: d.start, end: d.end }, d.mode, pixels * d.secondsPerPixel, duration);
    setGraphicPreview({ id: d.id, ...next });
    engine.scrub(d.mode === "end" ? Math.max(next.start, next.end - 1 / fps) : next.start);
  };
  const graphicUp = (commit: boolean) => {
    const d = graphicDrag.current;
    graphicDrag.current = null;
    if (!d) return;
    if (!d.moved) { if (d.pause) void engine.seek((Math.round(d.start * fps) + 0.5) / fps); return; }
    const next = graphicPreview;
    setGraphicPreview(null);
    setHeld(null);
    void engine.endScrub();
    if (!commit || !next || next.id !== d.id) return;
    if (d.pause) editor.apply(patchPause(d.id, { frame: Math.round(next.start * fps) }));
    else editor.apply(update([d.id], (a) => retimed(a, d.mode, next, fps)));
  };
  const spanOfGraphic = (a: Annotation) => {
    const moved = graphicPreview?.id === a.id ? graphicPreview : null;
    return { from: moved?.start ?? a.startFrame / fps, to: moved?.end ?? (a.endFrame == null ? duration : (a.endFrame + 1) / fps) };
  };

  const turnPage = (direction: -1 | 1) => { void engine.seek(Math.min(Math.max(0, view.start + direction * view.length), Math.max(0, duration - 0.05))); };

  return <section className="edit-timeline" data-context="timeline" aria-label="Edit timeline">
    <div className="timeline-heading">
      <span className="section-title">CODING TIMELINE</span>
      <span className="muted timeline-hint">{open ? `${open.name} open · drag its edges, or press [ and ]` : "Click a block to open it · drag its edges to retime"}</span>
      <span className="spacer" />
      <span className="zoom-choice" role="radiogroup" aria-label="Timeline zoom">
        {paged && <button type="button" aria-label="Earlier part of the match" disabled={!ready || view.start <= 0} onClick={() => turnPage(-1)}>‹</button>}
        {SPANS.map(([label, value]) => <button key={label} type="button" role="radio" aria-checked={span === value} className={span === value ? "active" : ""} onClick={() => setSpan(value)}>{label}</button>)}
        <button type="button" role="radio" aria-checked={span === -1} className={span === -1 ? "active" : ""} disabled={!openClip} title="Show only the open clip" onClick={() => setSpan(-1)}>Clip</button>
        {paged && <button type="button" aria-label="Later part of the match" disabled={!ready || viewEnd >= duration - 0.05} onClick={() => turnPage(1)}>›</button>}
      </span>
      <button type="button" className="small-action" disabled={!ready} title="Stop the picture on this frame while graphics play" onClick={onAddPause}>+ Pause</button>
      <span className="save-clip"><span className="muted">{formatClock(start)} → {formatClock(end)}</span><select aria-label="Save to folder" value={folderId} disabled={!video.file || disabled} onChange={e => onFolder(e.target.value)}>{library.folders.map(f => <option key={f.id} value={f.id}>{f.name}</option>)}</select><button className="small-action" disabled={!video.file || disabled || !library.folders.length} onClick={onSave}>+ Save clip</button></span>
    </div>

    <div className="coding" aria-label="Events by track">
      <div className="coding-inner">
        <div className="code-ruler">
          <span className="code-clock">{formatClock(video.currentTime)} <i>/ {formatClock(duration)}</i></span>
          <div className={`ruler-track ${ready ? "" : "disabled"}`} role="slider" aria-label="Timeline" aria-valuemin={view.start} aria-valuemax={viewEnd} aria-valuenow={video.currentTime} onPointerDown={rulerDown} onPointerMove={rulerMove} onPointerUp={rulerUp} onPointerCancel={rulerUp}>
            {inView(start, end) && end > start && <span className="ruler-range" style={{ left: left(start), width: width(start, end) }} />}
            {rulerTicks(view).map((t) => <span key={t} className="ruler-tick" style={{ left: left(t) }}>{formatClock(t)}</span>)}
            {periodRanges(video.periodMarks, duration).filter((p) => p.startSeconds > view.start && p.startSeconds < viewEnd).map((p) => <span key={p.id} className="ruler-mark" title={p.label} style={{ left: left(p.startSeconds) }} />)}
          </div>
        </div>

        {rows.map((folder, index) => {
          const clips = here.filter((c) => c.folderId === folder.id);
          const numbers = clipNumbers(clips);
          const live = activeTags.filter((t) => board.buttons.find((b) => b.id === t.buttonId)?.folderId === folder.id);
          return <div className={`code-row ${live.length ? "recording" : ""}`} role="group" aria-label={`${folder.name} track`} key={folder.id} style={{ ["--tag" as string]: colorOf(folder.id) }}>
            <span className="code-index">{index + 1}</span>
            <span className="code-name" title={folder.name}>{folder.name}</span>
            <span className="code-count" title={`${clips.length} clips`}>{clips.length}</span>
            <div className="code-track" onPointerDown={(e) => { if (e.target !== e.currentTarget || !ready) return; void engine.seek(timeAt(e, view)); }}>
              {clips.map((c) => {
                const range = preview?.id === c.id ? preview : c;
                if (!inView(range.start, range.end)) return null;
                const number = numbers.get(c.id) ?? 0;
                return <button key={c.id} type="button" disabled={disabled}
                  data-context="clip" data-clip={c.id} className={`code-block ${c.id === activeClip ? "active" : ""} ${preview?.id === c.id ? "dragging" : ""}`}
                  title={`${c.name} · ${formatClock(range.start)} → ${formatClock(range.end)}`}
                  aria-label={`Open ${c.name}`}
                  style={{ left: left(range.start), width: width(range.start, range.end) }}
                  onPointerDown={(e) => blockDown(e, c)} onPointerMove={blockMove} onPointerUp={() => blockUp(true)} onPointerCancel={() => blockUp(false)}
                  onClick={() => { if (skipClick.current) { skipClick.current = false; return; } onOpen(c); }}
                ><span>{number}</span></button>;
              })}
              {live.map((t) => <span key={t.buttonId} className="code-block live" style={{ left: left(t.start), width: width(t.start, Math.max(t.start, video.currentTime)) }}><span>REC</span></span>)}
            </div>
          </div>;
        })}
        {!rows.length && <p className="sequence-empty">Open a video and press a button on the tagging board to record an event.</p>}

        <div className="code-row pause-row" role="group" aria-label="Pause blocks">
          <span className="code-index">❚❚</span>
          <span className="code-name">Pauses</span>
          <span className="code-count">{pauses.length}</span>
          <div className="code-track">
            {pauses.map((p) => {
              const at = graphicPreview?.id === p.id ? graphicPreview.start : p.frame / fps;
              if (at < view.start || at > viewEnd) return null;
              const playing = held && held.frame === p.frame ? Math.min(1, held.elapsed / p.seconds) : 0;
              return <button key={p.id} type="button" disabled={disabled} className={`pause-block ${playing > 0 && playing < 1 ? "playing" : ""}`} style={{ left: left(at) }}
                title={`Pause · ${p.seconds}s at ${formatClock(at)} · drag to move`} aria-label={`Pause of ${p.seconds} seconds at ${formatClock(p.frame / fps)}`}
                onPointerDown={(e) => graphicDown(e, p.id, p.frame / fps, p.frame / fps + 1 / fps, true)} onPointerMove={graphicMove} onPointerUp={() => graphicUp(true)} onPointerCancel={() => graphicUp(false)}>
                <i style={{ width: `${playing * 100}%` }} /><span>❚❚ {p.seconds}s</span>
              </button>;
            })}
            {!pauses.length && <span className="muted">+ Pause stops the picture on a frame while its graphics play</span>}
          </div>
        </div>

        {scene.annotations.map((a, index) => {
          const { from, to } = spanOfGraphic(a);
          const picked = selection.includes(a.id);
          return <div className={`code-row graphic-row ${picked ? "picked" : ""}`} role="group" aria-label={`${a.name} timing`} key={a.id} style={{ ["--tag" as string]: a.style.stroke }}>
            <span className="code-index">G{index + 1}</span>
            <button type="button" className="code-name" title={a.name} disabled={disabled} onClick={() => editor.select([a.id])}>{a.name}</button>
            <span className="code-count" title={a.track?.length ? `${a.track.length} key points` : "Not following a player"}>{a.track?.length ? `◆${a.track.length}` : "–"}</span>
            <div className="code-track">
              {inView(from, to) && <button type="button" disabled={disabled} title={`${a.name} · ${formatClock(from)} → ${a.endFrame == null && graphicPreview?.id !== a.id ? "end" : formatClock(to)} · drag the edges or the block`}
                aria-label={`Timing of ${a.name}`} className={`graphic-block ${a.hidden ? "dim" : ""} ${picked ? "active" : ""} ${graphicPreview?.id === a.id ? "dragging" : ""}`}
                style={{ left: left(from), width: width(from, to) }}
                onPointerDown={(e) => graphicDown(e, a.id, from, to)} onPointerMove={graphicMove} onPointerUp={() => graphicUp(true)} onPointerCancel={() => graphicUp(false)}>
                <span>{a.name}</span>
                {a.track?.map((k) => {
                  const at = k.frame / fps;
                  return at >= Math.max(from, view.start) && at <= Math.min(to, viewEnd) ? <i key={k.frame} className="key-point" style={{ left: `${((at - Math.max(from, view.start)) / Math.max(1e-6, Math.min(to, viewEnd) - Math.max(from, view.start))) * 100}%` }} /> : null;
                })}
              </button>}
            </div>
          </div>;
        })}
        {!scene.annotations.length && <div className="code-row graphic-row"><span className="code-index">G</span><span className="code-name">Graphics</span><span className="code-count">0</span><div className="code-track graphics-empty"><span className="muted">Draw on the video: every graphic gets its own row to set when it appears and leaves</span></div></div>}

        <div className="coding-overlay" aria-hidden="true">
          {video.currentTime >= view.start && video.currentTime <= viewEnd && <span className="code-head" style={{ left: left(video.currentTime) }} />}
        </div>
      </div>
    </div>

    <div className="sequence-lane"><span className="lane-name">EXPORT</span><div className="clip-strip">{ticked.length ? <>{ticked.map((c, i) => <div className="timeline-clip" key={c.id} data-context="clip" data-clip={c.id} draggable={!disabled}
      onDragStart={e => { e.dataTransfer.setData("application/x-teamcore-clip", c.id); e.dataTransfer.effectAllowed = "move"; }}
      onDragOver={e => { if (!disabled && e.dataTransfer.types.includes("application/x-teamcore-clip")) { e.preventDefault(); e.dataTransfer.dropEffect = "move"; e.currentTarget.classList.add("drop-target"); } }}
      onDragLeave={e => e.currentTarget.classList.remove("drop-target")}
      onDrop={e => { e.preventDefault(); e.currentTarget.classList.remove("drop-target"); const rect = e.currentTarget.getBoundingClientRect(); onPlace(e.dataTransfer.getData("application/x-teamcore-clip"), c.id, e.clientX > rect.left + rect.width / 2); }}
      onDragEnd={e => e.currentTarget.classList.remove("drop-target")}>
<ClipThumb clip={c} /><button className="clip-jump" disabled={disabled} title={c.slide ? "Edit this title slide" : "Open this clip"} onClick={() => onOpen(c)}><strong>{String(i + 1).padStart(2, "0")} · {c.name}</strong><small>{c.slide ? `Title slide · ${(c.end - c.start).toFixed(1)}s` : `${c.file.name} · ${formatClock(c.start)} → ${formatClock(c.end)}`}</small></button><div className="clip-actions"><button disabled={disabled || i === 0} aria-label={`Move clip ${i + 1} earlier`} onClick={() => onMove(c.id, -1)}>←</button><button disabled={disabled || i === ticked.length - 1} aria-label={`Move clip ${i + 1} later`} onClick={() => onMove(c.id, 1)}>→</button><button disabled={disabled} aria-label={`Leave clip ${i + 1} out of the export`} onClick={() => onUntick(c.id)}>×</button></div></div>)}<span className="muted strip-total">{ticked.length} clips · {formatClock(sequenceDuration(ticked))}</span></> : <span className="sequence-empty">Ticked clips export in this order. Drag a clip before or after another.</span>}</div></div>
  </section>;
}
