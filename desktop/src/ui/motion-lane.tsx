import { useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import type { Annotation } from "../core/contracts/telestration-engine";
import { update, type EditorStore } from "../editor/document";
import { spanSeconds } from "../editor/motion";
import type { MotionPreview, PreviewState } from "../editor/motion-preview";
import { activeWindows, effectStart, motionLength } from "../core/motion/evaluate";
import { EFFECT_TYPES, EMPTY_MOTION, MOTION_PROPERTIES, patchEffect, patchKey, type Motion } from "../core/motion/model";

type Drag =
  | { kind: "effect"; id: string; mode: "move" | "trim"; pointerX: number; delay: number; duration: number; anchor: "start" | "end" }
  | { kind: "key"; id: string; property: Motion["tracks"][number]["property"]; pointerX: number; t: number };

/**
 * Animation lane of the selected graphic inside the coding timeline. Its scale
 * is the graphic's own clock (0 = the moment it appears), so motion that plays
 * during a pause block has room. Bars are effects (drag to move, right edge to
 * trim), diamonds are keyframes (drag to move); a click shows that moment.
 */
export function MotionLane({ graphic, shown, fps, editor, preview, previewing, clockNow, height, locked, disabled }: {
  graphic: Annotation;
  /** The same graphic on the presentation clock. */
  shown: Annotation;
  fps: number; editor: EditorStore; preview: MotionPreview; previewing: PreviewState | null;
  /** Presentation time of the video's current moment. */
  clockNow: number;
  height?: number | undefined; locked: boolean; disabled: boolean;
}) {
  const drag = useRef<Drag | null>(null);
  const moved = useRef(false);
  const [, redraw] = useState(0);
  const motion = graphic.motion ?? EMPTY_MOTION;
  const span = spanSeconds(shown, fps);
  const start = shown.startFrame / fps;
  const length = Math.max(1, Number.isFinite(span) ? span : motionLength(motion, span) + 0.5, ...motion.tracks.flatMap((t) => t.keys.map((k) => k.t)));
  const at = (t: number) => `${Math.min(100, Math.max(0, (t / length) * 100))}%`;
  const now = (previewing?.time ?? clockNow) - start;
  const windows = activeWindows(motion, span);
  const perPixel = (target: HTMLElement) => length / Math.max(1, target.parentElement?.getBoundingClientRect().width ?? 1);
  const blocked = locked || disabled || graphic.locked;

  const move = (event: ReactPointerEvent<HTMLElement>) => {
    const d = drag.current; if (!d) return;
    const delta = (event.clientX - d.pointerX) * perPixel(event.currentTarget);
    if (!moved.current && Math.abs(event.clientX - d.pointerX) < 3) return;
    if (!moved.current) { moved.current = true; editor.begin(); }
    editor.preview(update([graphic.id], (a) => {
      const m = a.motion ?? EMPTY_MOTION;
      if (d.kind === "key") return { ...a, motion: patchKey(m, d.property, d.id, { t: Math.max(0, d.t + delta) }) };
      if (d.mode === "trim") return { ...a, motion: patchEffect(m, d.id, { duration: Math.max(0.05, d.duration + delta / Math.max(1, m.effects.find(e => e.id === d.id)?.repeat ?? 1)) }) };
      // An effect timed from the end moves the other way: its delay is counted back from the moment the graphic leaves.
      return { ...a, motion: patchEffect(m, d.id, { delay: Math.max(0, d.delay + (d.anchor === "end" ? -delta : delta)) }) };
    }));
    redraw((n) => n + 1);
  };
  const up = () => { if (moved.current) editor.end(); drag.current = null; moved.current = false; };

  return <div className={`code-row motion-lane ${locked ? "locked" : ""}`} role="group" aria-label={`Animation of ${graphic.name}`} style={{ ["--tag" as string]: graphic.style.stroke }}>
    <span className="code-index">▶</span><span className="code-name" title="Effects and keyframes on the graphic's own clock">Animation</span><span className="code-count" title="Length of this lane in seconds">{length.toFixed(1)}s</span>
    <div className="code-track motion-track" style={{ minHeight: Math.max(height ?? 28, 34) }} onPointerDown={(e) => { if (e.target === e.currentTarget && !disabled) preview.seek(start + ((e.clientX - e.currentTarget.getBoundingClientRect().left) / Math.max(1, e.currentTarget.getBoundingClientRect().width)) * length); }}>
      {motion.effects.map((effect, index) => {
        const from = effectStart(effect, span);
        if (from == null) return null;
        const window = windows.find((w) => Math.abs(w.from - from) < 1e-6);
        const to = Math.min(length, effect.repeat === 0 && effect.anchor === "start" ? length : from + effect.duration * Math.max(1, effect.repeat));
        const label = EFFECT_TYPES.find((t) => t.id === effect.type)?.label ?? effect.type;
        return <button key={effect.id} type="button" disabled={blocked} className={`motion-bar ${effect.repeat === 0 ? "loop" : ""}`} aria-label={`Effect ${index + 1}: ${label}`} title={`${label} · ${from.toFixed(2)}s → ${window && !Number.isFinite(window.to) ? "repeats" : `${to.toFixed(2)}s`} · drag to move, right edge to trim`}
          style={{ left: at(from), width: `${Math.max(1.5, ((to - from) / length) * 100)}%`, top: 2 + (index % 2) * 13 }}
          onPointerDown={(e) => { if (e.button !== 0) return; const r = e.currentTarget.getBoundingClientRect(); e.currentTarget.setPointerCapture(e.pointerId); drag.current = { kind: "effect", id: effect.id, mode: e.clientX > r.right - Math.min(7, r.width * 0.3) ? "trim" : "move", pointerX: e.clientX, delay: effect.delay, duration: effect.duration, anchor: effect.anchor }; }}
          onPointerMove={move} onPointerUp={up} onPointerCancel={up}><span>{label}</span></button>;
      })}
      {motion.tracks.flatMap((track) => track.keys.map((key, index) => {
        const label = MOTION_PROPERTIES.find((p) => p.id === track.property)?.label ?? track.property;
        return <button key={`${track.property}-${key.id}`} type="button" disabled={blocked} className="motion-diamond" aria-label={`${label} keyframe ${index + 1} at ${key.t.toFixed(2)}s`} title={`${label} = ${key.value} at ${key.t.toFixed(2)}s · drag to move, click to show`} style={{ left: at(key.t) }}
          onPointerDown={(e) => { if (e.button !== 0) return; e.currentTarget.setPointerCapture(e.pointerId); drag.current = { kind: "key", id: key.id, property: track.property, pointerX: e.clientX, t: key.t }; }}
          onPointerMove={move} onPointerUp={() => { const clicked = !moved.current; up(); if (clicked) preview.seek(start + key.t); }} onPointerCancel={up} />;
      }))}
      {now >= 0 && now <= length && <span className="motion-head" aria-hidden="true" style={{ left: at(now) }} />}
      {!motion.effects.length && !motion.tracks.length && <span className="muted">No animation yet — apply a preset or add a keyframe in the Graphic inspector</span>}
    </div>
  </div>;
}
