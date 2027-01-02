import type { VideoEngine } from "../core/contracts";
import { removeCalibration, saveCalibration, type EditorStore } from "../editor/document";
import { useEditorState, type PitchDraftInfo, type PitchMode } from "../editor/editor-stage";
import { activeCalibration, pitchView, type PitchRegion, type PitchSetup } from "../editor/pitch-calibration";
import { useVideoState } from "./player";

const REGIONS: ReadonlyArray<{ id: PitchRegion; name: string }> = [
  { id: "left", name: "Left goal" }, { id: "centre", name: "Middle" }, { id: "right", name: "Right goal" }, { id: "behind", name: "Behind goal" },
];

/** The pitch outline is dragged onto the picture line by line: no click order, and any visible markings will do. */
export function PitchPanel({ store, engine, setup, onSetup, mode, onMode, grid, onGrid, disabled, draft }: {
  store: EditorStore; engine: VideoEngine; setup: PitchSetup; onSetup: (setup: PitchSetup) => void;
  mode: PitchMode; onMode: (mode: PitchMode) => void; grid: boolean; onGrid: (show: boolean) => void; disabled: boolean;
  draft: PitchDraftInfo;
}) {
  const { scene } = useEditorState(store);
  const video = useVideoState(engine.store);
  const reading = activeCalibration(scene.calibrations, video.frame, video.frameRate);
  const exact = reading ? !pitchView(reading)?.approximate : false;
  const editing = mode !== "off";
  const region = setup.region ?? "centre";
  const status = editing
    ? draft.exact ? `Pitch read exactly · ${draft.pins} points` : draft.pins ? `${draft.pins} point${draft.pins === 1 ? "" : "s"} · placed by eye so far` : "Drag the blue outline onto the picture"
    : reading ? (exact ? "Pitch read at this moment · metres available" : "Pitch placed by eye · perspective only, no metres") : "Pitch not read at this moment";
  return <div className="card pitch-card">
    <div className="label">Pitch reading</div>
    <p className={`pitch-status ${(editing ? draft.exact : reading) ? "on" : ""}`} role="status">{status}</p>
    <p className="hint">Pause on a clear moment. A blue outline of the whole pitch appears over the video with small square handles: on every corner, and on the left, right, top and bottom of the centre circle. Drag a handle onto the same spot in the picture and the outline stretches with it.</p>
    <ol className="pitch-steps">
      <li><b>1–3 handles</b> move, turn and stretch the outline for perspective.</li>
      <li><b>4 handles</b> that are not all on one line read the pitch exactly and give metres.</li>
      <li><b>Match painted lines</b> then moves the whole outline onto the white paint in the picture, arcs and circle included, and says how close it got.</li>
      <li>A straight line can be dragged anywhere along it to put that line in place. Double-click a point to remove it.</li>
    </ol>
    {editing && draft.paint && <p className={draft.paint.ok ? "pitch-status on" : "notice error"} role="status">{draft.paint.text}</p>}
    <div className="field">Camera is showing
      <div className="row pitch-regions" role="group" aria-label="Camera is showing">
        {REGIONS.map(r => <button key={r.id} type="button" disabled={disabled || editing} aria-pressed={region === r.id} className={region === r.id ? "active" : ""} onClick={() => onSetup({ ...setup, region: r.id })}>{r.name}</button>)}
      </div>
    </div>
    <div className="row">
      {editing ? <>
        <button type="button" className="primary" disabled={disabled || !draft.ready} onClick={() => onMode("save")}>Apply reading</button>
        <button type="button" disabled={disabled} title="Moves the whole outline onto the white lines found in this picture" onClick={() => onMode("snap")}>Match painted lines</button>
        <button type="button" disabled={disabled || !draft.pins} onClick={() => onMode("undo")}>Undo point</button>
        <button type="button" disabled={disabled || !draft.pins} onClick={() => onMode("reset")}>Start again</button>
        <button type="button" onClick={() => onMode("off")}>Cancel</button>
      </> : <button type="button" className="primary" disabled={disabled} onClick={() => { engine.pause(); onMode("mark"); }}>{reading ? "Read the pitch again" : "Read the pitch"}</button>}
      {reading && !editing && <button type="button" disabled={disabled} onClick={() => { engine.pause(); onMode("adjust"); }}>Adjust reading</button>}
    </div>
    {reading && !editing && <>
      <div className="row"><button type="button" aria-pressed={grid} onClick={() => onGrid(!grid)}>{grid ? "Hide pitch lines" : "Show pitch lines"}</button><button type="button" disabled={disabled} onClick={() => store.apply(removeCalibration(reading.id))}>Remove reading</button></div>
      <label className="field"><span><input type="checkbox" checked={reading.wholeVideo} disabled={disabled} onChange={e => store.apply(saveCalibration({ ...reading, wholeVideo: e.target.checked }))} /> Fixed camera: keep this reading</span></label>
    </>}
    {!reading && <label className="field"><span><input type="checkbox" checked={setup.wholeVideo} disabled={disabled || editing} onChange={e => onSetup({ ...setup, wholeVideo: e.target.checked })} /> Fixed camera: keep this reading</span></label>}
    <details className="graphic-controls"><summary>Pitch dimensions</summary><div className="pitch-sizes">{(["pitchLength", "pitchWidth"] as const).map(key => <label className="field" key={key}>{key === "pitchLength" ? "Length" : "Width"} (m)<input aria-label={key === "pitchLength" ? "Pitch length (m)" : "Pitch width (m)"} type="number" min={key === "pitchLength" ? 90 : 45} max={key === "pitchLength" ? 120 : 90} value={setup[key]} disabled={disabled || editing} onChange={e => onSetup({ ...setup, [key]: Math.max(key === "pitchLength" ? 90 : 45, Math.min(key === "pitchLength" ? 120 : 90, Number(e.target.value))) })} /></label>)}</div><p className="hint">Box and circle sizes are fixed by the laws. Pitch dimensions move the touchlines, halfway line and far goal.</p></details>
    <p className="hint">Only markings you can really see should be pinned; never guess a hidden line for metre measurements. A solved fit is not proof of accuracy: check an extra visible line or arc that you did not use, and do not rely on metres if it disagrees. A moving camera needs a new reading after a pan or zoom: this does not detect or follow the pitch automatically.</p>
  </div>;
}
