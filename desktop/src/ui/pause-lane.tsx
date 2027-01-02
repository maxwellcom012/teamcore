import { useRef, useState, type PointerEvent } from "react";
import type { AnnotationScene, PauseBlock } from "../core/contracts/telestration-engine";
import type { EditorStore } from "../editor/document";
import type { HoldStore } from "../editor/hold";
import { useHold } from "../editor/hold";
import { draggedPause, fromPresentation, MAX_PAUSE_SECONDS, patchPause, pausesOf, presentAt, removePause } from "../editor/timing";
import type { VideoEngine } from "../core/contracts";
import { formatClock } from "../core/video/timecode";
import { rulerTicks } from "../services/tagging/coding-timeline";

type Mode = "start" | "end" | "move";
/** Output-time lane: hold widths are durations, not fake source-video trims. */
export function PauseLane({ scene, editor, engine, hold, fps, duration, currentTime, disabled, locked, height, onAdd }: {
  scene: AnnotationScene; editor: EditorStore; engine: VideoEngine; hold: HoldStore;
  fps: number; duration: number; currentTime: number; disabled: boolean; locked: boolean;
  height?: number | undefined; onAdd: () => string | null;
}) {
  const pauses = pausesOf(scene);
  const held = useHold(hold);
  const [selected, select] = useState<string | null>(null);
  const [focused, focus] = useState(false);
  const [preview, setPreview] = useState<{ id: string; frame: number; seconds: number } | null>(null);
  const drag = useRef<{ pause: PauseBlock; mode: Mode; x: number; scale: number; viewStart: number; length: number; pauses: PauseBlock[]; latest: { frame: number; seconds: number } | null } | null>(null);
  const shown = preview ? pauses.map(p => p.id === preview.id ? { ...p, ...preview } : p) : pauses;
  const active = shown.find(p => p.id === selected);
  const total = duration + shown.reduce((sum, p) => sum + p.seconds, 0);
  const frame = Math.floor(currentTime * fps + 1e-6);
  const now = presentAt(shown, fps, frame, held?.frame === frame ? held.elapsed : 0);
  const anchor = active ? presentAt(shown, fps, active.frame) : now;
  const length = drag.current?.length ?? (focused ? Math.min(Math.max(0.001, total), Math.max(20, (active?.seconds ?? 0) + 4)) : Math.max(0.001, total));
  const viewStart = Math.max(0, Math.min(total - length, anchor - 2));
  const start = drag.current?.viewStart ?? (focused ? viewStart : 0);
  const percent = (time: number) => `${(time - start) / length * 100}%`;
  const blocked = disabled || locked;

  const seekPause = (p: PauseBlock) => {
    select(p.id); focus(true); engine.pause();
    void engine.seek((p.frame + 0.5) / fps).then(result => { if (result.ok && engine.store.get().frame === p.frame) hold.set({ frame: p.frame, elapsed: 0, running: false }); });
  };
  const down = (event: PointerEvent<HTMLElement>, p: PauseBlock, mode: Mode) => {
    event.stopPropagation();
    if (blocked || event.button !== 0) return;
    const lane = event.currentTarget.closest(".pause-output-track");
    if (!lane) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    select(p.id); engine.pause();
    drag.current = { pause: p, mode, x: event.clientX, scale: length / lane.getBoundingClientRect().width, viewStart: start, length, pauses, latest: null };
  };
  const move = (event: PointerEvent<HTMLElement>) => {
    const d = drag.current;
    if (!d || Math.abs(event.clientX - d.x) < 3 && !d.latest) return;
    d.latest = draggedPause(d.pauses, d.pause, fps, duration, d.mode, (event.clientX - d.x) * d.scale);
    setPreview({ id: d.pause.id, ...d.latest });
  };
  const up = (commit: boolean) => {
    const d = drag.current; drag.current = null; setPreview(null);
    if (!d) return;
    if (commit && d.latest) {
      editor.apply(patchPause(d.pause.id, d.latest));
      const saved = pausesOf(editor.get().scene).find(p => p.id === d.pause.id);
      if (saved) seekPause(saved);
    } else if (commit) seekPause(d.pause);
  };
  return <section className="pause-output" aria-label="Freeze frame editor">
    <div className="pause-output-heading"><strong>FREEZE FRAMES</strong><span className="muted">Output time · inserted holds, original video unchanged</span><span className="spacer" />
      <button type="button" disabled={disabled} aria-pressed={!focused} onClick={() => focus(false)}>Fit</button>
      <button type="button" disabled={disabled} aria-pressed={focused} onClick={() => focus(true)}>Detail</button>
      <button type="button" className="small-action" disabled={blocked} onClick={() => { const id = onAdd(); if (id) { select(id); focus(true); } }}>+ Freeze Frame</button>
    </div>
    <div className="pause-output-ruler" aria-label="Output time ruler">{rulerTicks({ start, length }).map(t => <span key={t} style={{ left: percent(t) }}>{formatClock(t)}</span>)}</div>
    <div className="pause-output-track" style={{ minHeight: Math.max(42, height ?? 0) }} onPointerDown={e => {
      if (blocked || e.target !== e.currentTarget) return;
      const rect = e.currentTarget.getBoundingClientRect();
      const time = start + Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width)) * length;
      const point = fromPresentation(shown, fps, time);
      engine.pause(); void engine.seek((point.frame + 0.5) / fps).then(result => {
        if (result.ok && engine.store.get().frame === point.frame) hold.set(point.pause ? { frame: point.frame, elapsed: point.hold, running: false } : null);
      });
    }}>
      {shown.map((p, index) => {
        const at = presentAt(shown, fps, p.frame), end = at + p.seconds;
        if (end < start || at > start + length) return null;
        const progress = held?.frame === p.frame ? Math.min(1, held.elapsed / p.seconds) : 0;
        return <div key={p.id} className={`pause-duration-block ${selected === p.id ? "selected" : ""}`} role="group" aria-label={`Freeze frame ${index + 1}`} style={{ left: percent(at), width: `${p.seconds / length * 100}%` }}>
          <i aria-hidden="true" className="pause-progress" style={{ width: `${progress * 100}%` }} />
          <button type="button" className="pause-grip start" aria-label={`Adjust freeze frame ${index + 1} start`} disabled={blocked} onPointerDown={e => down(e, p, "start")} onPointerMove={move} onPointerUp={() => up(true)} onPointerCancel={() => up(false)}>Ⅱ</button>
          <button type="button" className="pause-body" aria-label={`Select freeze frame ${index + 1}`} title={`Source frame ${p.frame} · hold ${p.seconds}s · drag to move`} disabled={blocked} onPointerDown={e => down(e, p, "move")} onPointerMove={move} onPointerUp={() => up(true)} onPointerCancel={() => up(false)} onClick={e => { if (e.detail === 0) seekPause(p); }}>❚❚ Pause · {p.seconds}s</button>
          <button type="button" className="pause-grip end" aria-label={`Adjust freeze frame ${index + 1} end`} disabled={blocked} onPointerDown={e => down(e, p, "end")} onPointerMove={move} onPointerUp={() => up(true)} onPointerCancel={() => up(false)}>Ⅱ</button>
        </div>;
      })}
      {now >= start && now <= start + length && <span className="pause-output-head" aria-hidden="true" style={{ left: percent(now) }} />}
      {!shown.length && <span className="muted">Choose a video frame, then + Freeze Frame. Drag either grip to change its duration.</span>}
    </div>
    {active && <div className="pause-editor" aria-label="Selected freeze frame"><strong>Pause</strong><span>Source: {formatClock(active.frame / fps)} · frame {active.frame}</span>
      <label>Hold <input aria-label="Selected freeze duration" type="number" min={0.5} max={MAX_PAUSE_SECONDS} step={0.1} value={active.seconds} disabled={blocked} onChange={e => { const seconds = Number(e.target.value); if (seconds > 0 && Number.isFinite(seconds)) editor.apply(patchPause(active.id, { seconds })); }} /> s</label>
      <button type="button" disabled={disabled} onClick={() => seekPause(active)}>Show frame</button><button type="button" disabled={blocked} onClick={() => { editor.apply(removePause(active.id)); hold.set(null); select(null); }}>Delete pause</button>
      <span className="muted">Start grip moves the source anchor · end grip changes hold length · centre moves the pause</span>
    </div>}
  </section>;
}