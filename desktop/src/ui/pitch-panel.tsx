import type { VideoEngine } from "../core/contracts";
import { removeCalibration, saveCalibration, type EditorStore } from "../editor/document";
import { useEditorState, type PitchMode } from "../editor/editor-stage";
import { activeCalibration, PRESETS, type PitchSetup } from "../editor/pitch-calibration";
import { useVideoState } from "./player";

/** Four visible handles, no click order: align the outline and verify all of the projected lines before saving. */
export function PitchPanel({ store, engine, setup, onSetup, mode, onMode, grid, onGrid, disabled }: {
  store: EditorStore; engine: VideoEngine; setup: PitchSetup; onSetup: (setup: PitchSetup) => void;
  mode: PitchMode; onMode: (mode: PitchMode) => void; grid: boolean; onGrid: (show: boolean) => void; disabled: boolean;
}) {
  const { scene } = useEditorState(store);
  const video = useVideoState(engine.store);
  const reading = activeCalibration(scene.calibrations, video.frame, video.frameRate);
  const editing = mode !== "off";
  const small = setup.landmarks[0]?.startsWith("ga_");
  return <div className="card pitch-card">
    <div className="label">Pitch reading</div>
    <p className={`pitch-status ${reading ? "on" : ""}`} role="status">{editing ? "Align the outline on the video" : reading ? "Pitch read at this moment" : "Visual perspective · no metre measurements yet"}</p>
    <p className="hint">Pause on a clear view of the box. Drag the numbered handles onto its four painted corners. The goal line is the edge between 1 and 2; the front line is between 3 and 4. Check that the blue lines match the real pitch, then apply.</p>
    <div className="row" role="group" aria-label="Pitch outline">
      <button type="button" disabled={disabled || editing} aria-pressed={!small} className={!small ? "active" : ""} onClick={() => onSetup({ ...setup, landmarks: PRESETS[0]!.landmarks })}>Penalty area</button>
      <button type="button" disabled={disabled || editing} aria-pressed={!!small} className={small ? "active" : ""} onClick={() => onSetup({ ...setup, landmarks: PRESETS[2]!.landmarks })}>Goal area</button>
    </div>
    <label className="field">Goal in the picture<select aria-label="Goal in the picture" value={setup.goalEdge ?? "left"} disabled={disabled || editing} onChange={e => onSetup({ ...setup, goalEdge: e.target.value as NonNullable<PitchSetup["goalEdge"]> })}><option value="left">Left</option><option value="right">Right</option><option value="top">Top</option><option value="bottom">Bottom</option></select></label>
    <svg className="pitch-guide" viewBox="0 0 240 108" role="img" aria-label="Outline guide: goal line joins handles 1 and 2, front line joins 3 and 4">
      <path d="M45 18V90H195V18Z M45 39H79V69H45" fill="none" stroke="#a5f3fc" strokeWidth="1.4" />
      <path d="M45 18V90" stroke="#22d3ee" strokeWidth="4" />
      {[[45,18],[45,90],[195,90],[195,18]].map(([x,y],i) => <g key={i}><circle cx={x} cy={y} r={10} fill="#07151c" stroke="#22d3ee" /><text x={x} y={y!+4} textAnchor="middle" fontSize="11" fill="#fff">{i+1}</text></g>)}
      <text x="112" y="48" fontSize="11" fill="#c8d7de">1–2 goal line</text><text x="112" y="65" fontSize="11" fill="#c8d7de">3–4 front line</text>
    </svg>
    <div className="row">
      {editing ? <><button type="button" className="primary" disabled={disabled} onClick={() => onMode("save")}>Apply reading</button><button type="button" onClick={() => onMode("off")}>Cancel</button></> : <button type="button" className="primary" disabled={disabled} onClick={() => { engine.pause(); onMode("mark"); }}>Align pitch outline</button>}
      {reading && !editing && <button type="button" disabled={disabled} onClick={() => { engine.pause(); onMode("adjust"); }}>Adjust reading</button>}
    </div>
    {reading && !editing && <>
      <div className="row"><button type="button" aria-pressed={grid} onClick={() => onGrid(!grid)}>{grid ? "Hide pitch lines" : "Show pitch lines"}</button><button type="button" disabled={disabled} onClick={() => store.apply(removeCalibration(reading.id))}>Remove reading</button></div>
      <label className="field"><span><input type="checkbox" checked={reading.wholeVideo} disabled={disabled} onChange={e => store.apply(saveCalibration({ ...reading, wholeVideo: e.target.checked }))} /> Fixed camera: keep this reading</span></label>
    </>}
    {!reading && <label className="field"><span><input type="checkbox" checked={setup.wholeVideo} disabled={disabled || editing} onChange={e => onSetup({ ...setup, wholeVideo: e.target.checked })} /> Fixed camera: keep this reading</span></label>}
    <details className="graphic-controls"><summary>Pitch dimensions</summary><div className="pitch-sizes">{(["pitchLength", "pitchWidth"] as const).map(key => <label className="field" key={key}>{key === "pitchLength" ? "Length" : "Width"} (m)<input aria-label={key === "pitchLength" ? "Pitch length (m)" : "Pitch width (m)"} type="number" min={key === "pitchLength" ? 90 : 45} max={key === "pitchLength" ? 120 : 90} value={setup[key]} disabled={disabled || editing} onChange={e => onSetup({ ...setup, [key]: Math.max(key === "pitchLength" ? 90 : 45, Math.min(key === "pitchLength" ? 120 : 90, Number(e.target.value))) })} /></label>)}</div><p className="hint">Box dimensions are fixed. Pitch dimensions affect touchlines and halfway only.</p></details>
    <p className="hint">If a corner is outside the picture or its line is hidden, choose another moment. Never guess it for metre measurements. A moving camera needs a new reading after a pan or zoom; this does not detect or track the pitch automatically.</p>
  </div>;
}
