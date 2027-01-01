import { useState } from "react";
import type { Annotation } from "../core/contracts/telestration-engine";
import type { VideoEngine } from "../core/contracts";
import { useVideoState } from "../ui/player";
import { newId, update, type EditorStore } from "./document";
import { useEditorState } from "./editor-stage";
import { holdOn, useHold, type HoldStore } from "./hold";
import { pausesOf, presentAt, presented } from "./timing";
import { motionSupport, previewLength, spanSeconds } from "./motion";
import { usePreview, type MotionPreview } from "./motion-preview";
import { DEFAULT_BEZIER, EASINGS, type EasingKind, type EasingSpec } from "../core/motion/easing";
import {
  addEffect, addKey, cloneMotion, createEffect, duplicateEffect, duplicateKey, EFFECT_TYPES, EMPTY_MOTION, hasMotion, MOTION_PROPERTIES, neighbourKeyTime, patchEffect, patchKey, removeEffect, removeKey, trackOf,
  type EffectType, type Motion, type MotionEffect, type MotionProperty,
} from "../core/motion/model";
import { cubicAt } from "./geometry";
import { trackValue } from "../core/motion/evaluate";
import { allPresets, builtInPreset, deletePreset, duplicatePreset, motionFromPreset, presetCategoryOf, savePreset, type PresetDocument } from "../core/motion/presets";

const seconds = (value: number) => `${(Math.round(value * 100) / 100).toFixed(2)}s`;

function EasingField({ label, value, onChange }: { label: string; value: EasingSpec; onChange: (next: EasingSpec) => void }) {
  const bezier = value.bezier ?? DEFAULT_BEZIER;
  return <>
    <label className="motion-field"><span>Easing</span>
      <select aria-label={`${label} easing`} value={value.kind} onChange={(e) => { const kind = e.target.value as EasingKind; onChange(kind === "bezier" ? { kind, bezier: value.bezier ?? DEFAULT_BEZIER } : { kind }); }}>
        {EASINGS.map((e) => <option key={e.id} value={e.id}>{e.label}</option>)}
      </select>
    </label>
    {value.kind === "bezier" && <div className="motion-bezier" role="group" aria-label={`${label} Bézier control points`}>
      {(["x1", "y1", "x2", "y2"] as const).map((name, i) => <label key={name}><span>{name}</span><input aria-label={`${label} Bézier ${name}`} type="number" step={0.05} min={i % 2 === 0 ? 0 : -2} max={i % 2 === 0 ? 1 : 3} value={bezier[i]} onChange={(e) => { const next = [...bezier] as [number, number, number, number]; next[i] = e.target.valueAsNumber; if (Number.isFinite(next[i])) onChange({ kind: "bezier", bezier: next }); }} /></label>)}
    </div>}
  </>;
}

/**
 * Animation and keyframes of the selected graphic. Everything it changes is
 * the graphic's own motion data in the scene (one undo step per change); the
 * preview buttons only move the shared preview clock.
 */
export function MotionPanel({ store, engine, hold, preview, presets, onPresets, clipboard }: {
  store: EditorStore; engine: VideoEngine; hold: HoldStore; preview: MotionPreview;
  presets: PresetDocument; onPresets: (next: PresetDocument) => void;
  clipboard: { current: Motion | null };
}) {
  const { scene, selection } = useEditorState(store);
  const { frame, frameRate } = useVideoState(engine.store);
  const previewing = usePreview(preview);
  const held = holdOn(useHold(hold), frame);
  const [property, setProperty] = useState<MotionProperty>("opacity");
  const [presetId, setPresetId] = useState("");
  const [presetName, setPresetName] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [, bump] = useState(0);
  const selected = scene.annotations.filter((a) => selection.includes(a.id));
  const first = selected[0];
  if (!first) return <div className="card motion-card"><div className="label">Animation</div><p className="hint">Select a graphic to animate it: presets, effects and keyframes belong to the graphic and are saved with it.</p></div>;

  const fps = frameRate > 0 ? frameRate : 30;
  const pauses = pausesOf(scene);
  const shown = presented(first, pauses, fps);
  const startTime = shown.startFrame / fps;
  const span = spanSeconds(shown, fps);
  const videoClock = presentAt(pauses, fps, frame, held);
  const now = Math.max(0, (previewing?.time ?? videoClock) - startTime);
  const motion = first.motion ?? EMPTY_MOTION;
  const support = motionSupport(first.kind);
  if (motion.path) support.properties.push("pathProgress");
  if ("closed" in first && first.closed && !support.properties.includes("fillOpacity")) support.properties.push("fillOpacity");
  const category = presetCategoryOf(first.kind);
  const choices = allPresets(presets, category);
  const chosen = choices.find((p) => p.id === presetId) ?? choices.find((p) => p.id === motion.presetId) ?? choices[0]!;
  const activeProperty = support.properties.includes(property) ? property : support.properties[0]!;
  const track = trackOf(motion, activeProperty);
  const meta = MOTION_PROPERTIES.find((p) => p.id === activeProperty)!;
  const single = selected.length === 1;
  if (first.locked) return <div className="card motion-card"><div className="label">Animation · locked</div><p className="hint">Unlock this graphic in Layers before editing its animation.</p></div>;

  const setMotion = (ids: readonly string[], make: (a: Annotation) => Motion | undefined) => store.apply(update(ids, (a) => {
    if (a.locked) return a;
    const next = make(a);
    if (next === a.motion) return a;
    const { motion: _old, ...rest } = a;
    return (next && hasMotion(next) ? { ...rest, motion: next, style: { ...a.style, live: false, motionSeconds: 0 } } : { ...rest, style: { ...a.style, live: false, motionSeconds: 0 } }) as Annotation;
  }));
  const edit = (change: (m: Motion) => Motion) => setMotion([first.id], (a) => change(a.motion ?? EMPTY_MOTION));
  const playSelected = () => { engine.pause(); preview.play(startTime, previewLength(shown, fps)); };
  const pauseHere = pauses.find((p) => p.frame === frame);
  const playFrame = () => { engine.pause(); preview.play(videoClock, pauseHere ? Math.max(0.5, pauseHere.seconds - held) : 4); };
  const baseValue = (): number | string => {
    if (activeProperty === "color") return first.style.stroke;
    const current = track ? trackValue(track, now) : null;
    return current ?? meta.base;
  };
  const goKey = (direction: -1 | 1) => { const t = neighbourKeyTime(motion, now, direction); if (t != null) preview.seek(startTime + t); };

  return (
    <div className="card motion-card" aria-label="Animation">
      <div className="label">Animation{selected.length > 1 ? ` · ${selected.length} graphics` : ""}</div>
      <div className="motion-row">
        <label className="motion-field grow"><span>Preset</span>
          <select aria-label="Animation preset" value={chosen.id} onChange={(e) => setPresetId(e.target.value)}>
            {choices.map((p) => <option key={p.id} value={p.id}>{p.builtIn ? p.name : `${p.name} (yours)`}</option>)}
          </select>
        </label>
        <button type="button" aria-label="Apply preset" onClick={() => { setMotion(selection, () => motionFromPreset(chosen)); setMessage(null); }}>Apply</button>
      </div>
      {chosen.description && <p className="hint">{chosen.description}</p>}
      <div className="row">
        <button type="button" aria-label="Preview animation" disabled={!hasMotion(first.motion)} onClick={playSelected} title="Plays this graphic's animation while the picture stays on this frame">▶ Preview</button>
        <button type="button" aria-label="Preview all graphics on this frame" onClick={playFrame} title="Plays every graphic from this moment while the picture stays on this frame">▶ Frame</button>
        <button type="button" aria-label="Stop preview" disabled={!previewing} onClick={() => preview.stop()}>■ Stop</button>
      </div>
      <div className="row">
        <button type="button" aria-label="Restore preset defaults" disabled={!builtInPreset(motion.presetId) && !presets.presets.some((p) => p.id === motion.presetId)} onClick={() => { const source = allPresets(presets).find((p) => p.id === motion.presetId); if (source) setMotion(selection, () => motionFromPreset(source)); }} title="Puts the applied preset back to its original values">Restore defaults</button>
        <button type="button" aria-label="Copy animation" disabled={!hasMotion(first.motion)} onClick={() => { clipboard.current = first.motion ?? null; bump((n) => n + 1); }}>Copy</button>
        <button type="button" aria-label="Paste animation" disabled={!clipboard.current} onClick={() => { const source = clipboard.current; if (source) setMotion(selection, () => cloneMotion(source)); }}>Paste</button>
        <button type="button" aria-label="Remove animation" disabled={!selected.some((a) => hasMotion(a.motion))} onClick={() => setMotion(selection, () => undefined)}>Remove</button>
      </div>
      {single && <>
        <div className="motion-row">
          <input aria-label="New preset name" placeholder="Save this animation as…" value={presetName} onChange={(e) => setPresetName(e.target.value)} />
          <button type="button" aria-label="Save as preset" disabled={!hasMotion(first.motion) || !presetName.trim()} onClick={() => {
            try { const id = `user-${newId()}`; onPresets(savePreset(presets, { id, name: presetName, category, motion: cloneMotion(first.motion!) })); setPresetId(id); setPresetName(""); setMessage("Preset saved for all projects."); }
            catch (cause) { setMessage(cause instanceof Error ? cause.message : "The preset could not be saved."); }
          }}>Save</button>
        </div>
        <div className="row">
          <button type="button" aria-label="Duplicate preset" onClick={() => { try { const id = `user-${newId()}`; onPresets(duplicatePreset(presets, chosen, id)); setPresetId(id); setMessage(null); } catch (cause) { setMessage(cause instanceof Error ? cause.message : "The preset could not be copied."); } }}>Duplicate preset</button>
          <button type="button" aria-label="Delete preset" disabled={chosen.builtIn} title={chosen.builtIn ? "Built-in presets cannot be deleted" : "Delete this saved preset"} onClick={() => { onPresets(deletePreset(presets, chosen.id)); setPresetId(""); }}>Delete preset</button>
        </div>
        {message && <p className="hint" role="status">{message}</p>}

        <div className="label motion-sub">Effects · {motion.effects.length}</div>
        {motion.effects.map((effect, index) => {
          const info = EFFECT_TYPES.find((t) => t.id === effect.type)!;
          const set = (patch: Partial<Omit<MotionEffect, "id">>) => edit((m) => patchEffect(m, effect.id, patch));
          const name = `Effect ${index + 1}`;
          return <details className="motion-effect" key={effect.id} open={motion.effects.length <= 2}>
            <summary><strong>{info.label}</strong><span className="muted">{effect.anchor === "end" ? "before it leaves" : `at ${seconds(effect.delay)}`} · {seconds(effect.duration)}{effect.repeat === 0 ? " · loop" : effect.repeat > 1 ? ` × ${effect.repeat}` : ""}</span></summary>
            <div className="motion-grid">
              <label className="motion-field"><span>Type</span><select aria-label={`${name} type`} value={effect.type} onChange={(e) => edit((m) => ({ ...m, effects: m.effects.map((x) => x.id === effect.id ? createEffect(e.target.value as EffectType, { delay: effect.delay, anchor: effect.anchor }, () => effect.id) : x) }))}>{support.effects.map((id) => <option key={id} value={id}>{EFFECT_TYPES.find((t) => t.id === id)!.label}</option>)}</select></label>
              <label className="motion-field"><span>Timed from</span><select aria-label={`${name} anchor`} value={effect.anchor} onChange={(e) => set({ anchor: e.target.value as "start" | "end" })}><option value="start">Appearance</option><option value="end" disabled={!Number.isFinite(span)}>Before it leaves</option></select></label>
              <label className="motion-field"><span>{effect.anchor === "end" ? "Ends before leaving (s)" : "Delay (s)"}</span><input aria-label={`${name} delay`} type="number" min={0} step={0.1} value={effect.delay} onChange={(e) => Number.isFinite(e.target.valueAsNumber) && set({ delay: e.target.valueAsNumber })} /></label>
              <label className="motion-field"><span>Duration (s)</span><input aria-label={`${name} duration`} type="number" min={0.05} step={0.1} value={effect.duration} onChange={(e) => Number.isFinite(e.target.valueAsNumber) && set({ duration: e.target.valueAsNumber })} /></label>
              <EasingField label={name} value={effect.easing} onChange={(easing) => set({ easing })} />
              <label className="motion-field"><span>Repeat (0 = loop)</span><input aria-label={`${name} repeat`} type="number" min={0} max={999} step={1} value={effect.repeat} onChange={(e) => Number.isFinite(e.target.valueAsNumber) && set({ repeat: e.target.valueAsNumber })} /></label>
              <label className="motion-field"><span>Direction</span><select aria-label={`${name} direction`} value={effect.direction} onChange={(e) => set({ direction: e.target.value as MotionEffect["direction"] })}><option value="normal">Forward</option><option value="reverse">Reverse</option><option value="pingpong">Ping-pong</option></select></label>
              {!["fade_in", "fade_out", "draw_on", "draw_off", "rotate", "move"].includes(effect.type) && <label className="motion-field wide"><span>Intensity {Math.round(effect.intensity * 100)}%</span><input aria-label={`${name} intensity`} type="range" min={0} max={100} value={Math.round(effect.intensity * 100)} onPointerDown={() => store.begin()} onPointerUp={() => store.end()} onKeyUp={() => store.end()} onChange={(e) => store.preview(update([first.id], (a) => ({ ...a, motion: patchEffect(a.motion ?? EMPTY_MOTION, effect.id, { intensity: Number(e.target.value) / 100 }) })))} /></label>}
              {effect.type === "move" && <>
                <label className="motion-field"><span>Move X (% of picture)</span><input aria-label={`${name} move X`} type="number" step={1} value={Math.round((effect.dx ?? 0) * 1000) / 10} onChange={(e) => Number.isFinite(e.target.valueAsNumber) && set({ dx: e.target.valueAsNumber / 100 })} /></label>
                <label className="motion-field"><span>Move Y (% of picture)</span><input aria-label={`${name} move Y`} type="number" step={1} value={Math.round((effect.dy ?? 0) * 1000) / 10} onChange={(e) => Number.isFinite(e.target.valueAsNumber) && set({ dy: e.target.valueAsNumber / 100 })} /></label>
              </>}
              {effect.type === "rotate" && <label className="motion-field"><span>Turns per cycle</span><input aria-label={`${name} turns`} type="number" step={0.25} value={effect.turns ?? 1} onChange={(e) => Number.isFinite(e.target.valueAsNumber) && set({ turns: e.target.valueAsNumber })} /></label>}
            </div>
            <div className="row">
              <button type="button" aria-label={`Duplicate ${name}`} onClick={() => edit((m) => duplicateEffect(m, effect.id))}>Duplicate</button>
              <button type="button" aria-label={`Delete ${name}`} onClick={() => edit((m) => removeEffect(m, effect.id))}>Delete</button>
            </div>
          </details>;
        })}
        <label className="motion-field"><span>Add effect</span>
          <select aria-label="Add effect" value="" onChange={(e) => { if (e.target.value) edit((m) => addEffect(m, createEffect(e.target.value as EffectType))); }}>
            <option value="">Choose…</option>
            {support.effects.map((id) => <option key={id} value={id}>{EFFECT_TYPES.find((t) => t.id === id)!.label}</option>)}
          </select>
        </label>

        <div className="label motion-sub">Follow an analyst-drawn path</div>
        <label className="motion-field"><span>Path source</span><select aria-label="Follow drawn path" value="" onChange={e => {
          const path = scene.annotations.find(a => a.id === e.target.value);
          if (!path || !("points" in path) || path.points.length < 2) return;
          const points = path.kind === "curved_arrow" ? Array.from({length:61},(_,i)=>cubicAt(path.points[0],path.points[1],path.points[2],path.points[3],i/60)) : path.points;
          const origin = points[0]!;
          edit(m => { let next=addKey(m,"pathProgress",{t:0,value:0,easing:{kind:"easeInOut"}});next=addKey(next,"pathProgress",{t:2,value:100});return {...next,path:points.map(p=>({x:p.x-origin.x,y:p.y-origin.y}))}; });
        }}><option value="">Choose a drawn line or curve…</option>{scene.annotations.filter(a=>a.id!==first.id && "points" in a && a.points.length>=2).map(a=><option key={a.id} value={a.id}>{a.name}</option>)}</select></label>
        {motion.path && <><p className="hint">The path is copied as displacement from this graphic's resting position. Edit Path progression keyframes to change the timing.</p><button type="button" aria-label="Remove followed path" onClick={()=>edit(m=>{const {path:_drop,...rest}=m;return {...rest,tracks:rest.tracks.filter(t=>t.property!=="pathProgress")};})}>Remove path</button></>}
        <div className="label motion-sub">Keyframes</div>
        <p className="hint">Time is counted from the moment the graphic appears. Now: <strong aria-label="Animation time now">{seconds(now)}</strong>{Number.isFinite(span) ? ` of ${seconds(span)}` : ""}</p>
        <div className="motion-row">
          <label className="motion-field grow"><span>Property</span>
            <select aria-label="Keyframe property" value={activeProperty} onChange={(e) => setProperty(e.target.value as MotionProperty)}>
              {support.properties.map((id) => { const p = MOTION_PROPERTIES.find((x) => x.id === id)!; const n = trackOf(motion, id)?.keys.length ?? 0; return <option key={id} value={id}>{p.label}{n ? ` · ${n}` : ""}</option>; })}
            </select>
          </label>
          <button type="button" aria-label="Add keyframe" onClick={() => edit((m) => addKey(m, activeProperty, { t: now, value: baseValue() }))}>+ Key here</button>
        </div>
        <div className="row">
          <button type="button" aria-label="Previous keyframe" disabled={neighbourKeyTime(motion, now, -1) == null} onClick={() => goKey(-1)}>◀ Key</button>
          <button type="button" aria-label="Next keyframe" disabled={neighbourKeyTime(motion, now, 1) == null} onClick={() => goKey(1)}>Key ▶</button>
        </div>
        {track?.keys.map((key, index) => {
          const name = `${meta.label} key ${index + 1}`;
          const current = Math.abs(key.t - now) < 0.006;
          return <div className={`motion-key ${current ? "current" : ""}`} key={key.id} role="group" aria-label={name}>
            <button type="button" className="key-go" aria-label={`Go to ${name}`} title="Show the graphics at this keyframe" onClick={() => preview.seek(startTime + key.t)}>◆</button>
            <label><span>s</span><input aria-label={`${name} time`} type="number" min={0} step={0.05} value={key.t} onChange={(e) => Number.isFinite(e.target.valueAsNumber) && edit((m) => patchKey(m, activeProperty, key.id, { t: e.target.valueAsNumber }))} /></label>
            {activeProperty === "color"
              ? <input aria-label={`${name} value`} type="color" value={String(key.value)} onChange={(e) => edit((m) => patchKey(m, activeProperty, key.id, { value: e.target.value }))} />
              : <label><span>{meta.unit}</span><input aria-label={`${name} value`} type="number" step={activeProperty === "visible" ? 1 : activeProperty === "rotation" ? 5 : 1} value={Number(key.value)} onChange={(e) => Number.isFinite(e.target.valueAsNumber) && edit((m) => patchKey(m, activeProperty, key.id, { value: e.target.valueAsNumber }))} /></label>}
            <select aria-label={`${name} interpolation`} value={key.easing.kind} disabled={activeProperty === "visible"} title="How the value travels to the next keyframe" onChange={(e) => { const kind = e.target.value as EasingKind; edit((m) => patchKey(m, activeProperty, key.id, { easing: kind === "bezier" ? { kind, bezier: DEFAULT_BEZIER } : { kind } })); }}>{EASINGS.map((e) => <option key={e.id} value={e.id}>{e.label}</option>)}</select>
            <button type="button" aria-label={`Duplicate ${name}`} title="Copy this keyframe half a second later" onClick={() => edit((m) => duplicateKey(m, activeProperty, key.id))}>⧉</button>
            <button type="button" aria-label={`Delete ${name}`} onClick={() => edit((m) => removeKey(m, activeProperty, key.id))}>×</button>
          </div>;
        })}
        {!track?.keys.length && <p className="hint">No keyframes for {meta.label.toLowerCase()} yet. Two or more keyframes make the value travel between them.</p>}
      </>}
    </div>
  );
}
