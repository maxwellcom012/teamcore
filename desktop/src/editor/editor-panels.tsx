import { useEffect, useRef, useState, type RefObject } from "react";
import { createPortal } from "react-dom";
import type { Annotation, AnnotationLayer, AnnotationStyle } from "../core/contracts/telestration-engine";
import type { VideoEngine } from "../core/contracts";
import { useVideoState } from "../ui/player";
import { copyOf, duplicate, expandGroups, group, paste, remove, rename, reorder, setLayerVisible, ungroup, update, type EditorStore } from "./document";
import { ANNOTATION_LIBRARY, LIBRARY_CATEGORIES, type LibraryItem } from "./library";
import { hasMotion } from "../core/motion/model";
import { useEditorState } from "./editor-stage";
import { depthLabel, PALETTE, TOOLS, type ToolId } from "./tools";
import { activeCalibration, measuredSummary, pitchViews, viewFor } from "./pitch-calibration";
import { StudioIcon } from "../ui/studio-icon";
import { canMove, liveSpeed, DEFAULT_GLOW, presetOf, ringLayout, RING_PRESETS } from "./materials";
import { isBroadcastKind } from "./broadcast-shapes";
import { addPause, DEFAULT_PAUSE_SECONDS, MAX_PAUSE_SECONDS, patchPause, pausesOf, removePause, trackOffset, withoutTrackKey, withTrackKey } from "./timing";
import { formatClock } from "../core/video/timecode";
import { newId } from "./document";
import { isTypingTarget } from "../core/shortcuts/registry";

const LAYER_LABEL: Record<AnnotationLayer, string> = { ground: "Ground", above: "Above players", screen: "Screen" };

const TOOL_GROUPS: ReadonlyArray<{ label: string; icon: ToolId; tools: readonly ToolId[] }> = [
  { label: "Arrows", icon: "arrow", tools: ["arrow", "curved_arrow", "dashed_arrow", "lofted_arrow", "ribbon_arrow", "chevron_arrow", "arrow_3d", "line", "pen"] },
  { label: "Rings", icon: "neon_ring", tools: ["neon_ring", "ring", "disc_ring"] },
  { label: "Areas", icon: "polygon", tools: ["rectangle", "ellipse", "polygon", "zone_3d"] },
  { label: "Text", icon: "text", tools: ["text", "label", "pitch_text", "player_tag"] },
];

export function ToolBar({ tool, onTool, store, template = null, onLibrary, onOpenLibrary }: { tool: ToolId; onTool: (t: ToolId) => void; store: EditorStore; template?: LibraryItem | null; onLibrary?: (item: LibraryItem) => void; onOpenLibrary?: () => void }) {
  const [library, setLibrary] = useState<{ x: number; y: number } | null>(null);
  const libraryRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!library) return;
    const close = (e: PointerEvent) => { if (!libraryRef.current?.contains(e.target as Node)) setLibrary(null); };
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") { e.stopImmediatePropagation(); setLibrary(null); } };
    window.addEventListener("pointerdown", close); window.addEventListener("keydown", key, true);
    return () => { window.removeEventListener("pointerdown", close); window.removeEventListener("keydown", key, true); };
  }, [library]);
  const { canUndo, canRedo, selection } = useEditorState(store);
  const [menu, setMenu] = useState<{ group: typeof TOOL_GROUPS[number]; x: number; y: number } | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!menu) return;
    menuRef.current?.querySelector<HTMLButtonElement>("button")?.focus();
    const close = (e: PointerEvent) => { if (!menuRef.current?.contains(e.target as Node)) setMenu(null); };
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") { e.stopImmediatePropagation(); setMenu(null); } };
    const resize = () => setMenu(null);
    window.addEventListener("pointerdown", close); window.addEventListener("keydown", key, true); window.addEventListener("resize", resize);
    return () => { window.removeEventListener("pointerdown", close); window.removeEventListener("keydown", key, true); window.removeEventListener("resize", resize); };
  }, [menu]);
  const button = (id: ToolId) => { const t = TOOLS.find(t => t.id === id)!; return <button key={id} type="button" aria-label={t.label} aria-pressed={tool === id} className={`tool-button ${tool === id ? "active" : ""}`} onClick={() => onTool(id)} title={`${t.label} (${t.key.toUpperCase()})`}><StudioIcon name={id} /></button>; };
  return <div className="toolbar" role="toolbar" aria-label="Drawing tools">
    {button("select")}
    {!onOpenLibrary && TOOL_GROUPS.map(group => <button key={group.label} type="button" className={`tool-group ${group.tools.includes(tool) ? "active" : ""}`} aria-label={group.label} aria-haspopup="menu" aria-expanded={menu?.group.label === group.label} onClick={e => { const r = e.currentTarget.getBoundingClientRect(); setMenu(menu?.group.label === group.label ? null : { group, x: Math.max(8, Math.min(r.left, window.innerWidth-244)), y: r.bottom+6 }); }}><StudioIcon name={group.tools.includes(tool) ? tool : group.icon} /><span>{group.label}</span><small>▾</small></button>)}
    {!onOpenLibrary && <><span className="sep" />{["formation", "spotlight", "player_marker", "measurement"].map(id => button(id as ToolId))}</>}
    {onOpenLibrary && <button type="button" className="tool-group" aria-label="Open visualizations library" onClick={onOpenLibrary}><StudioIcon name="layers" /><span>Visualizations</span></button>}
    {!onOpenLibrary && onLibrary && <button type="button" className={`tool-group ${template ? "active" : ""}`} aria-label="Annotation library" aria-haspopup="dialog" aria-expanded={!!library} title="Annotation library: predefined graphics with their animation" onClick={e => { const r = e.currentTarget.getBoundingClientRect(); setLibrary(library ? null : { x: Math.max(8, Math.min(r.left, window.innerWidth - 568)), y: r.bottom + 6 }); }}><StudioIcon name="duplicate" /><span>{template ? template.label : "Library"}</span><small>▾</small></button>}
    <span className="sep" />
    <button className="icon-button" aria-label="Undo" type="button" disabled={!canUndo} onClick={() => store.undo()} title="Undo (Ctrl+Z)"><StudioIcon name="undo" /></button>
    <button className="icon-button" aria-label="Redo" type="button" disabled={!canRedo} onClick={() => store.redo()} title="Redo (Ctrl+Shift+Z)"><StudioIcon name="redo" /></button>
    <button className="icon-button" aria-label="Duplicate" type="button" disabled={!selection.length} onClick={() => dup(store)} title="Duplicate"><StudioIcon name="duplicate" /></button>
    <button className="icon-button" aria-label="Delete" type="button" disabled={!selection.length} onClick={() => store.apply(remove(selection))} title="Delete"><StudioIcon name="delete" /></button>
    {menu && createPortal(<div ref={menuRef} className="studio-context-menu tool-menu" role="menu" aria-label={`${menu.group.label} tools`} style={{ left: menu.x, top: menu.y }}><div className="context-heading">{menu.group.label}</div>{menu.group.tools.map(id => { const t = TOOLS.find(t => t.id === id)!; return <button type="button" role="menuitem" key={id} onClick={() => { onTool(id); setMenu(null); }}><StudioIcon name={id} /><span>{t.label}</span><kbd>{t.key.toUpperCase()}</kbd></button>; })}</div>, document.fullscreenElement ?? document.body)}
    {library && onLibrary && createPortal(<div ref={libraryRef} className="studio-context-menu library-menu" role="dialog" aria-label="Annotation library" style={{ left: library.x, top: library.y }}>
      {LIBRARY_CATEGORIES.map(category => <section key={category} aria-label={category}><div className="context-heading">{category}</div>
        {ANNOTATION_LIBRARY.filter(entry => entry.category === category).map(entry => <button type="button" key={entry.id} aria-label={entry.label} aria-pressed={template?.id === entry.id} className={template?.id === entry.id ? "active" : ""} title={entry.hint} onClick={() => { onLibrary(entry); setLibrary(null); }}><StudioIcon name={entry.tool} /><span>{entry.label}</span>{entry.presetId && <small title="Starts with an animation">▶</small>}</button>)}
      </section>)}
    </div>, document.fullscreenElement ?? document.body)}
  </div>;
}

/** The two properties changed most often, next to the tools: colour and thickness of the selection or the next graphic. */
export function QuickStyle({ store, style, onStyle, tool, onMore }: { store: EditorStore; style: AnnotationStyle; onStyle: (s: AnnotationStyle) => void; tool: ToolId; onMore: () => void }) {
  const { scene, selection } = useEditorState(store);
  const selected = scene.annotations.filter((a) => selection.includes(a.id) && !a.locked);
  if (tool === "select" && !selected.length) return null;
  const current = selected[0]?.style ?? style;
  const set = (patch: Partial<AnnotationStyle>) => {
    onStyle({ ...style, ...patch });
    if (selected.length) store.apply(update(selected.map((a) => a.id), (a) => ({ ...a, style: { ...a.style, ...patch } })));
  };
  return <div className="quick-style" role="group" aria-label={selected.length ? "Selected graphic style" : "Next graphic style"}>
    <span className="quick-label">{selected.length ? `${selected.length} selected` : "Next graphic"}</span>
    {PALETTE.map((color) => <button type="button" key={color} className={`swatch ${current.stroke === color ? "active" : ""}`} aria-label={`Colour ${color}`} aria-pressed={current.stroke === color} title={`Colour ${color}`} style={{ background: color }} onClick={() => set({ stroke: color })} />)}
    <label title="Line thickness"><span>Width</span><input type="number" aria-label="Quick line thickness" min={1} max={30} value={current.strokeWidth} onChange={(e) => { const strokeWidth = Math.min(30, Math.max(1, e.target.valueAsNumber || 1)); set({ strokeWidth }); }} /></label>
    <button type="button" className="ghost" aria-label="All graphic properties" title="All properties (Graphics panel)" onClick={onMore}><StudioIcon name="settings" size={15} /></button>
  </div>;
}

function dup(store: EditorStore) {
  const { change, newIds } = duplicate(store.get().selection);
  store.apply(change);
  store.select(newIds);
}

/** Style applied to the next object, and to the selection when something is selected. */
export function PropertiesPanel({
  store,
  engine,
  style,
  onStyle,
  textRef,
  tool,
}: {
  store: EditorStore;
  engine: VideoEngine;
  style: AnnotationStyle;
  onStyle: (s: AnnotationStyle) => void;
  textRef: RefObject<HTMLInputElement | null>;
  tool: ToolId;
}) {
  const { scene, selection } = useEditorState(store);
  const { frame, frameRate } = useVideoState(engine.store);
  const selected = scene.annotations.filter((a) => selection.includes(a.id));
  const first = selected[0];
  const views = pitchViews(scene.calibrations);
  const followed = first ? viewFor(first, views) : null;
  const reading = activeCalibration(scene.calibrations, frame, frameRate);
  const measured = first && followed ? measuredSummary(first, followed) : null;
  const pauseAtStart = first ? pausesOf(scene).find((p) => p.frame === first.startFrame) ?? null : null;
  const current = first?.style ?? style;
  const kind = first?.kind ?? (tool === "dashed_arrow" ? "arrow" : tool);
  const arrow = ["arrow", "curved_arrow", "lofted_arrow", "ribbon_arrow", "chevron_arrow", "arrow_3d"].includes(kind);
  const hasFill = (first && "closed" in first && first.closed === true) || ["rectangle", "ellipse", "polygon", "zone_3d", "formation", "label", "spotlight", "ring", "neon_ring", "disc_ring", "player_marker"].includes(kind);
  const hasDash = ["arrow", "line", "curved_arrow", "pen", "polygon", "rectangle", "ellipse", "measurement"].includes(kind);

  const setStyle = (patch: Partial<AnnotationStyle>) => {
    onStyle({ ...style, ...patch });
    if (selected.length) store.apply(update(selection, (a) => ({ ...a, style: { ...a.style, ...patch } })));
  };
  const setAll = (patch: (a: Annotation) => Annotation) => store.apply(update(selection, patch));

  // Slider drags record one undo step.
  const sliderProps = {
    onPointerDown: () => selected.length && store.begin(),
    onPointerUp: () => store.end(),
    onKeyUp: () => store.end(),
  };
  const liveStyle = (patch: Partial<AnnotationStyle>) => {
    onStyle({ ...style, ...patch });
    if (!selected.length) return;
    const change = update(selection, (a) => ({ ...a, style: { ...a.style, ...patch } }));
    store.preview(change);
  };

  return (
    <div className="card">
      <div className="label">{first ? (selected.length > 1 ? `${selected.length} objects` : first.name) : "Next object style"}</div>
      <div className="swatches">
        {PALETTE.map((c) => (
          <button key={c} type="button" aria-label={`Color ${c}`} className={`swatch ${current.stroke === c ? "active" : ""}`} style={{ background: c }} onClick={() => setStyle({ stroke: c })} />
        ))}
        <input type="color" aria-label="Custom color" value={current.stroke} onChange={(e) => liveStyle({ stroke: e.target.value })} onBlur={() => store.end()} onFocus={() => selected.length && store.begin()} />
      </div>
      <div className="label inspector-section">Appearance</div>
      {first && "box" in first && selected.length === 1 && <div className="size-fields" role="group" aria-label="Size and rotation">
        {([["Width %", "width", 100], ["Height %", "height", 100], ["Rotation °", "rotation", 1]] as const).map(([label, key, scale]) => <label key={key}><span>{label}</span><input aria-label={label} type="number" step={key === "rotation" ? 1 : 0.5} value={Math.round(first.box[key] * scale * 10) / 10} onChange={(e) => { const value = e.target.valueAsNumber; if (!Number.isFinite(value)) return; store.apply(update([first.id], (a) => "box" in a ? { ...a, box: { ...a.box, [key]: key === "rotation" ? Math.max(-360, Math.min(360, value)) : Math.max(0.005, Math.min(2, value / scale)) } } : a)); }} /></label>)}
      </div>}
      <label className="field">
        Stroke {current.strokeWidth}px
        <input type="range" min={1} max={16} value={current.strokeWidth} {...sliderProps} onChange={(e) => liveStyle({ strokeWidth: Number(e.target.value) })} />
      </label>
      <label className="field">
        Opacity {Math.round(current.opacity * 100)}%
        <input type="range" min={10} max={100} value={Math.round(current.opacity * 100)} {...sliderProps} onChange={(e) => liveStyle({ opacity: Number(e.target.value) / 100 })} />
      </label>
      {hasFill && <label className="field">
        Fill {Math.round(current.fillOpacity * 100)}%
        <input type="range" min={0} max={100} value={Math.round(current.fillOpacity * 100)} {...sliderProps} onChange={(e) => liveStyle({ fillOpacity: Number(e.target.value) / 100 })} />
      </label>}
      {hasDash && <div className="row">
        {(["solid", "dashed", "dotted"] as const).map((d) => (
          <button key={d} type="button" className={current.dash === d ? "active" : ""} onClick={() => setStyle({ dash: d })}>
            {d[0]!.toUpperCase() + d.slice(1)}
          </button>
        ))}
      </div>}
      {(["arrow", "curved_arrow"].includes(kind)) && <div className="row">
        {(["none", "end", "both"] as const).map((h) => (
          <button key={h} type="button" className={current.arrowHeads === h ? "active" : ""} onClick={() => setStyle({ arrowHeads: h })}>
            {h === "none" ? "No head" : h === "end" ? "Head →" : "Both ↔"}
          </button>
        ))}
      </div>}

      {arrow && kind !== "chevron_arrow" && <details className="graphic-controls"><summary>Arrow head &amp; shadow</summary>
        <label className="field">Arrow head size {Math.round(current.headSize ?? current.strokeWidth * 5)}px<input aria-label="Arrow head size" type="range" min={6} max={80} value={current.headSize ?? current.strokeWidth * 5} {...sliderProps} onChange={e => liveStyle({ headSize: Number(e.target.value) })} /></label>
        <label className="field">Shadow strength<input aria-label="Shadow strength" type="range" min={0} max={100} value={(current.shadowOpacity ?? 0.4) * 100} {...sliderProps} onChange={e => liveStyle({ shadowOpacity: Number(e.target.value) / 100 })} /></label>
        <label className="field">Shadow softness<input aria-label="Shadow softness" type="range" min={0} max={40} value={current.shadowBlur ?? 8} {...sliderProps} onChange={e => liveStyle({ shadowBlur: Number(e.target.value) })} /></label>
        {(["shadowX", "shadowY"] as const).map(key => <label className="field" key={key}>{key === "shadowX" ? "Shadow horizontal offset" : "Shadow vertical offset"}<input type="range" min={-40} max={40} value={current[key] ?? (key === "shadowY" ? 4 : 0)} {...sliderProps} onChange={e => liveStyle({ [key]: Number(e.target.value) })} /></label>)}
      </details>}
      {first?.kind === "formation" && <div className="formation-controls">
        <label className="field"><span><input type="checkbox" checked={current.formationFill !== false} onChange={e => setStyle({ formationFill: e.target.checked })} /> Shaded formation area</span></label>
        {followed && <label className="field"><span><input type="checkbox" checked={current.showDistances !== false} onChange={e => setStyle({ showDistances: e.target.checked })} /> Show measured distances (metres)</span></label>}
        <p className="hint">{followed ? "Links without a typed label show the distance measured on the read pitch." : "Labels and distances below are entered by you; read the pitch to measure metres."}</p>
        {first.points.map((_, i) => <label className="field" key={`player-${i}`}>Player {i + 1}<input aria-label={`Formation player ${i + 1}`} value={first.playerLabels?.[i] ?? ""} onChange={e => setAll(a => a.kind === "formation" ? { ...a, playerLabels: a.points.map((_, j) => j === i ? e.target.value : a.playerLabels?.[j] ?? "") } : a)} /></label>)}
        {first.points.slice(1).map((_, i) => <label className="field" key={`edge-${i}`}>Link {i + 1} label<input aria-label={`Formation link ${i + 1}`} placeholder="Measured value or tactical label" value={first.edgeLabels?.[i] ?? ""} onChange={e => setAll(a => a.kind === "formation" ? { ...a, edgeLabels: a.points.slice(1).map((_, j) => j === i ? e.target.value : a.edgeLabels?.[j] ?? "") } : a)} /></label>)}
      </div>}
      {first && (isBroadcastKind(first.kind) || canMove(first.kind)) && (
        <div className="light-controls">
          <div className="label">Light &amp; motion</div>
          {(first.kind === "neon_ring" || first.kind === "ring" || first.kind === "player_marker" || first.kind === "formation" || first.kind === "spotlight" || first.kind === "ribbon_arrow" || first.kind === "lofted_arrow") && (
            <label className="field">
              Glow {Math.round((current.glow ?? DEFAULT_GLOW) * 100)}%
              <input aria-label="Glow" type="range" min={0} max={100} value={Math.round((current.glow ?? DEFAULT_GLOW) * 100)} {...sliderProps} onChange={(e) => liveStyle({ glow: Number(e.target.value) / 100 })} />
            </label>
          )}
          {(first.kind === "neon_ring" || first.kind === "ring" || first.kind === "player_marker") && (() => {
            const layout = ringLayout(current);
            const active = presetOf(current);
            return (
              <>
                <div className="ring-presets" role="group" aria-label="Ring style">
                  {RING_PRESETS.map((preset) => (
                    <button key={preset.id} type="button" className={active === preset.id ? "active" : ""} onClick={() => setStyle({ segments: preset.segments, gap: preset.gap, innerRing: preset.inner })}>{preset.label}</button>
                  ))}
                </div>
                <label className="field">
                  Segments {layout.segments}
                  <input aria-label="Ring segments" type="range" min={1} max={36} value={layout.segments} {...sliderProps} onChange={(e) => liveStyle({ segments: Number(e.target.value) })} />
                </label>
                <label className="field">
                  Gap {Math.round(layout.gap * 100)}%
                  <input aria-label="Ring gap" type="range" min={0} max={80} value={Math.round(layout.gap * 100)} {...sliderProps} onChange={(e) => liveStyle({ gap: Number(e.target.value) / 100 })} />
                </label>
                <label className="field">
                  Rotation {Math.round(current.ringTurn ?? 0)}°
                  <input aria-label="Ring rotation" type="range" min={0} max={360} value={Math.round(current.ringTurn ?? 0)} {...sliderProps} onChange={(e) => liveStyle({ ringTurn: Number(e.target.value) })} />
                </label>
                <label className="field"><span><input type="checkbox" aria-label="Inner ring" checked={layout.inner} onChange={(e) => setStyle({ innerRing: e.target.checked })} /> Thin inner ring</span></label>
              </>
            );
          })()}
          {first.kind === "spotlight" && (
            <label className="field">
              Darken the rest of the picture {Math.round((current.dim ?? 0) * 100)}%
              <input aria-label="Darken the rest of the picture" type="range" min={0} max={85} value={Math.round((current.dim ?? 0) * 100)} {...sliderProps} onChange={(e) => liveStyle({ dim: Number(e.target.value) / 100 })} />
            </label>
          )}
          {isBroadcastKind(first.kind) && <label className="field">Entrance motion (seconds)<input aria-label="Entrance motion" type="number" min={0} max={2} step={0.1} value={current.motionSeconds ?? 0} onChange={e => setStyle({ motionSeconds: Math.min(2, Math.max(0, Number(e.target.value))) })} /></label>}
          {canMove(first.kind) && <>
            <label className="field"><span><input type="checkbox" aria-label="Continuous motion" checked={current.live === true} onChange={e => setStyle({ live: e.target.checked })} /> Continuous motion</span></label>
            {current.live && <div className="row" role="group" aria-label="Motion speed">{([0.5,1,2] as const).map(speed => <button key={speed} type="button" className={liveSpeed(current) === speed ? "active" : ""} onClick={() => setStyle({ liveSpeed: speed })}>{speed === 0.5 ? "Slow" : speed === 1 ? "Normal" : "Fast"}</button>)}</div>}
          </>}
          <p className="hint">Play the video to see motion. It follows video time and is included in the local export; Pause holds it still.</p>
        </div>
      )}
      {first && depthLabel(first.kind) && !(first.kind === "pitch_text" && followed) && (
        <label className="field">
          {depthLabel(first.kind)} {Math.round((current.depth ?? 0.6) * 100)}%
          <input type="range" min={0} max={100} value={Math.round((current.depth ?? 0.6) * 100)} {...sliderProps} onChange={(e) => liveStyle({ depth: Number(e.target.value) / 100 })} />
        </label>
      )}
      {first && first.layer !== "screen" && (followed || reading) && (
        <label className="field"><span><input type="checkbox" aria-label="Follow pitch reading" checked={!!followed} onChange={(e) => {
          const id = reading?.id;
          setAll((a) => {
            if (a.layer === "screen") return a;
            if (e.target.checked) return id ? { ...a, calibrationId: id } : a;
            const { calibrationId: _dropped, ...rest } = a;
            return rest as Annotation;
          });
        }} /> Follow pitch reading (real perspective)</span></label>
      )}
      {measured && <p className="measured">On the pitch: {measured}</p>}
      {first && (
        <>
          {"text" in first && selected.length === 1 && (
            <label className="field">
              {first.kind === "measurement" ? (followed ? "Distance label (empty = measured metres)" : "Distance label (enter measured value)") : "Text"}
              <input
                ref={textRef}
                value={first.text ?? ""}
                onFocus={() => store.begin()}
                onBlur={() => store.end()}
                onChange={(e) => store.preview(update([first.id], (a) => ({ ...a, text: e.target.value })))}
              />
            </label>
          )}
          <div className="label" style={{ marginTop: 10 }}>Layer</div>
          <div className="row">
            {(["ground", "above", "screen"] as const).map((l) => (
              <button key={l} type="button" className={first.layer === l ? "active" : ""} onClick={() => setAll((a) => ({ ...a, layer: l }))}>
                {LAYER_LABEL[l]}
              </button>
            ))}
          </div>
          <div className="row">
            <button type="button" onClick={() => store.apply(reorder(selection, "front"))}>To front</button>
            <button type="button" onClick={() => store.apply(reorder(selection, "forward"))}>Forward</button>
            <button type="button" onClick={() => store.apply(reorder(selection, "backward"))}>Backward</button>
            <button type="button" onClick={() => store.apply(reorder(selection, "back"))}>To back</button>
          </div>
          <div className="label" style={{ marginTop: 10 }}>Visible on frames</div>
          <p className="hint">
            {first.startFrame.toLocaleString()} → {first.endFrame == null ? "end" : first.endFrame.toLocaleString()}
          </p>
          <div className="row">
            <button type="button" onClick={() => setAll((a) => ({ ...a, startFrame: frame, endFrame: a.endFrame != null && a.endFrame < frame ? null : a.endFrame }))}>Start here</button>
            <button type="button" onClick={() => setAll((a) => ({ ...a, endFrame: Math.max(a.startFrame, frame) }))}>End here</button>
            <button type="button" onClick={() => setAll((a) => ({ ...a, startFrame: frame, endFrame: frame }))}>This frame only</button>
            <button type="button" onClick={() => setAll((a) => ({ ...a, startFrame: 0, endFrame: null }))}>Whole video</button>
          </div>
          {pauseAtStart && selected.length === 1 && (
            <div className="pause-timing">
              <label className="field">Appears {first.startHold ?? 0}s into the pause
                <input aria-label="Appears after seconds of the pause" type="range" min={0} max={pauseAtStart.seconds} step={0.1} value={first.startHold ?? 0} {...sliderProps}
                  onChange={(e) => store.preview(update([first.id], (a) => { const value = Number(e.target.value); const { startHold: _drop, ...rest } = a; return (value > 0 ? { ...rest, startHold: value } : rest) as Annotation; }))} />
              </label>
              {first.endFrame === pauseAtStart.frame && <label className="field">{first.endHold == null ? "Stays for the whole pause" : `Leaves ${first.endHold}s into the pause`}
                <input aria-label="Leaves after seconds of the pause" type="range" min={0} max={pauseAtStart.seconds} step={0.1} value={first.endHold ?? pauseAtStart.seconds} {...sliderProps}
                  onChange={(e) => store.preview(update([first.id], (a) => { const value = Number(e.target.value); const { endHold: _drop, ...rest } = a; return (value < pauseAtStart.seconds - 0.05 ? { ...rest, endHold: Math.max(value, (a.startHold ?? 0) + 0.2) } : rest) as Annotation; }))} />
              </label>}
            </div>
          )}
          <div className="label" style={{ marginTop: 10 }}>Follow a player</div>
          {first.track?.length ? <>
            <p className="hint">{first.track.length} key {first.track.length === 1 ? "point" : "points"}. Go to another moment and drag the graphic onto the player: a key point is saved there and the graphic glides between them.</p>
            <div className="row">
              <button type="button" onClick={() => setAll((a) => { const at = trackOffset(a.track, frame); return { ...a, track: withTrackKey(a.track, { frame, ...at }) }; })}>Key point here</button>
              <button type="button" disabled={!first.track.some((k) => k.frame === frame) || first.track.length < 2} onClick={() => setAll((a) => ({ ...a, track: withoutTrackKey(a.track, frame) }))}>Remove this key</button>
              <button type="button" onClick={() => setAll((a) => { const { track: _drop, ...rest } = a; return rest as Annotation; })}>Stop following</button>
            </div>
          </> : <>
            <div className="row"><button type="button" aria-label="Follow a player" onClick={() => setAll((a) => ({ ...a, track: [{ frame, dx: 0, dy: 0 }] }))}>Follow a player</button></div>
            <p className="hint">Marks where the graphic is now. Then move through the video and drag it onto the player every second or so; it moves smoothly in between, in the preview and in the exported video.</p>
          </>}
          <div className="row" style={{ marginTop: 6 }}>
            <button type="button" onClick={() => setAll((a) => ({ ...a, locked: !first.locked }))}>{first.locked ? "Unlock" : "Lock"}</button>
            <button type="button" onClick={() => setAll((a) => ({ ...a, hidden: !first.hidden }))}>{first.hidden ? "Show" : "Hide"}</button>
          </div>
        </>
      )}
    </div>
  );
}

/** Pause blocks of this video: the picture stops on a frame for a few seconds while its graphics play. */
export function PausePanel({ store, engine }: { store: EditorStore; engine: VideoEngine }) {
  const { scene } = useEditorState(store);
  const { frame, frameRate, status } = useVideoState(engine.store);
  const fps = frameRate > 0 ? frameRate : 30;
  const pauses = pausesOf(scene);
  const here = pauses.find((p) => p.frame === frame);
  return (
    <div className="card pause-card">
      <div className="label">Pause blocks</div>
      <p className="hint">The picture stops on the frame while rings, arrows and text appear and move, then the video goes on. Pauses are part of the exported video.</p>
      {pauses.map((p) => (
        <div className={`pause-item ${p.frame === frame ? "active" : ""}`} key={p.id}>
          <button type="button" className="pause-go" title="Go to this pause" onClick={() => void engine.seek((p.frame + 0.5) / fps)}>❚❚ {formatClock(p.frame / fps)}</button>
          <label>
            <input aria-label={`Pause length at ${formatClock(p.frame / fps)}`} type="number" min={0.5} max={MAX_PAUSE_SECONDS} step={0.5} value={p.seconds} onChange={(e) => { const seconds = Number(e.target.value); if (Number.isFinite(seconds) && seconds > 0) store.apply(patchPause(p.id, { seconds })); }} />
            <span>s</span>
          </label>
          <button type="button" className="ghost" aria-label={`Remove pause at ${formatClock(p.frame / fps)}`} onClick={() => store.apply(removePause(p.id))}>×</button>
        </div>
      ))}
      <button type="button" className="wide-action" disabled={status !== "ready" || !!here} onClick={() => { engine.pause(); store.apply(addPause({ id: newId(), frame, seconds: DEFAULT_PAUSE_SECONDS })); }}>{here ? "This frame already has a pause" : "+ Pause on this frame"}</button>
    </div>
  );
}

export function LayersPanel({ store, engine }: { store: EditorStore; engine: VideoEngine }) {
  const { scene, selection } = useEditorState(store);
  const { frame } = useVideoState(engine.store);
  const listRef = useRef<HTMLDivElement | null>(null);
  const layers = ["screen", "above", "ground"] as const;
  const [renaming, setRenaming] = useState<{ id: string; name: string } | null>(null);
  const picked = scene.annotations.filter((a) => selection.includes(a.id));
  const grouped = picked.some((a) => a.groupId);
  const oneGroup = picked.length > 1 && picked.every((a) => a.groupId && a.groupId === picked[0]!.groupId);
  const groupNumbers = new Map<string, number>();
  for (const a of scene.annotations) if (a.groupId && !groupNumbers.has(a.groupId)) groupNumbers.set(a.groupId, groupNumbers.size + 1);
  const finishRename = (commit: boolean) => { if (renaming && commit) store.apply(rename(renaming.id, renaming.name)); setRenaming(null); };

  useEffect(() => {
    listRef.current?.querySelector(".obj.selected")?.scrollIntoView({ block: "nearest" });
  }, [selection]);

  return (
    <div className="card">
      <div className="label">Layers &amp; objects</div>
      <div className="row object-actions">
        <button type="button" aria-label="Group selected graphics" disabled={picked.length < 2 || oneGroup} onClick={() => store.apply(group(selection))} title="Group (Ctrl+G): selected, moved and ordered together; each keeps its own properties">Group</button>
        <button type="button" aria-label="Ungroup selected graphics" disabled={!grouped} onClick={() => store.apply(ungroup(selection))} title="Ungroup (Ctrl+Shift+G)">Ungroup</button>
        <button type="button" aria-label="Rename selected graphic" disabled={picked.length !== 1} onClick={() => setRenaming({ id: picked[0]!.id, name: picked[0]!.name })}>Rename</button>
      </div>
      <div ref={listRef} className="layers">
        {layers.map((layer) => {
          const items = scene.annotations.filter((a) => a.layer === layer).reverse();
          const shown = scene.layerVisibility[layer];
          return (
            <div key={layer} className="layer-group">
              <div className="layer-head">
                <span>{LAYER_LABEL[layer]}</span>
                <button type="button" onClick={() => store.apply(setLayerVisible(layer, !shown))}>{shown ? "Hide" : "Show"}</button>
              </div>
              {layer === "above" && <div className="obj slot">Player foreground · configure in Effects</div>}
              {items.map((a) => {
                const onFrame = frame >= a.startFrame && (a.endFrame == null || frame <= a.endFrame);
                return (
                  <div
                    key={a.id}
                    className={`obj ${selection.includes(a.id) ? "selected" : ""} ${!onFrame || a.hidden ? "dim" : ""}`}
                    onClick={(e) => {
                      // A grouped graphic brings its group; Alt picks the single graphic.
                      const own = e.altKey ? [a.id] : expandGroups(scene, [a.id]);
                      store.select(e.shiftKey ? (selection.includes(a.id) ? selection.filter((i) => !own.includes(i)) : [...selection, ...own]) : own);
                    }}
                    onDoubleClick={() => setRenaming({ id: a.id, name: a.name })}
                  >
                    <span className="dotc" style={{ background: a.style.stroke }} />
                    {renaming?.id === a.id
                      ? <input className="name" aria-label="Graphic name" autoFocus value={renaming.name} onClick={(e) => e.stopPropagation()} onChange={(e) => setRenaming({ id: a.id, name: e.target.value })} onBlur={() => finishRename(true)} onKeyDown={(e) => { if (e.key === "Enter") finishRename(true); if (e.key === "Escape") finishRename(false); }} />
                      : <span className="name" title={a.groupId ? `${a.name} · group ${groupNumbers.get(a.groupId)}` : a.name}>{a.groupId && <i className="group-tag">G{groupNumbers.get(a.groupId)}</i>}{hasMotion(a.motion) && <i className="motion-tag" title="Animated">▶</i>}{a.name}</span>}
                    <button type="button" aria-label={a.hidden ? "Show" : "Hide"} onClick={(e) => (e.stopPropagation(), store.apply(update([a.id], (x) => ({ ...x, hidden: !x.hidden }))))}>
                      {a.hidden ? "Show" : "Hide"}
                    </button>
                    <button type="button" aria-label={a.locked ? "Unlock" : "Lock"} onClick={(e) => (e.stopPropagation(), store.apply(update([a.id], (x) => ({ ...x, locked: !x.locked }))))}>
                      {a.locked ? "Unlock" : "Lock"}
                    </button>
                  </div>
                );
              })}
            </div>
          );
        })}
        {scene.annotations.length === 0 && <p className="hint">Pick a tool and draw on the video.</p>}
      </div>
    </div>
  );
}

/** Editor shortcuts. Player keys (Space, arrows, S, F, +, −, 0) are left to the player. */
export function useEditorShortcuts(store: EditorStore, onTool: (t: ToolId) => void, suspended = false, history?: { undo: () => boolean; redo: () => boolean }, extras?: { clipboard: { current: Annotation[] }; frame: () => number; preview: () => void }) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (suspended) return;
      if (isTypingTarget(event.target)) return;
      const mod = event.ctrlKey || event.metaKey;
      const key = event.key.toLowerCase();
      if (mod && key === "z") {
        event.preventDefault();
        if (event.shiftKey) { if (history?.redo() !== true) store.redo(); }
        else if (history?.undo() !== true) store.undo();
      } else if (mod && key === "y") {
        event.preventDefault();
        if (history?.redo() !== true) store.redo();
      } else if (mod && key === "d") {
        event.preventDefault();
        dup(store);
      } else if (mod && key === "g") {
        event.preventDefault();
        store.apply(event.shiftKey ? ungroup(store.get().selection) : group(store.get().selection));
      } else if (mod && key === "c" && extras) {
        if (store.get().selection.length) { event.preventDefault(); extras.clipboard.current = copyOf(store.get().scene, store.get().selection); }
      } else if (mod && key === "v" && extras) {
        if (extras.clipboard.current.length) {
          event.preventDefault();
          const pasted = paste(extras.clipboard.current, { startFrame: extras.frame() });
          store.apply(pasted.change);
          store.select(pasted.newIds);
        }
      } else if (event.altKey && !mod && key === "p" && extras) {
        event.preventDefault();
        extras.preview();
      } else if (mod && key === "a") {
        event.preventDefault();
        store.select(store.get().scene.annotations.map((a) => a.id));
      } else if (!mod && (event.key === "Delete" || event.key === "Backspace")) {
        if (store.get().selection.length) {
          event.preventDefault();
          store.apply(remove(store.get().selection));
        }
      } else if (event.key === "Escape") {
        store.select([]);
        onTool("select");
      } else if (!mod && !event.altKey && !event.shiftKey) {
        const tool = TOOLS.find((t) => t.key === key);
        if (tool) onTool(tool.id);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [store, onTool, suspended, history, extras]);
}
