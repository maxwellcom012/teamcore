import type { VideoEngine } from "../core/contracts";
import { removeCalibration, saveCalibration, type EditorStore } from "../editor/document";
import { useEditorState, type PitchMode } from "../editor/editor-stage";
import { activeCalibration, fitError, landmarks, MAX_MARKS, pitchMarkings, PRESETS, setupProblem, type PitchSetup } from "../editor/pitch-calibration";
import { useVideoState } from "./player";

/** Reads the pitch from four marked points of its lines so ground graphics follow the real camera view and distances are in metres. */
export function PitchPanel({ store, engine, setup, onSetup, mode, onMode, grid, onGrid, disabled }: {
  store: EditorStore;
  engine: VideoEngine;
  setup: PitchSetup;
  onSetup: (setup: PitchSetup) => void;
  mode: PitchMode;
  onMode: (mode: PitchMode) => void;
  grid: boolean;
  onGrid: (show: boolean) => void;
  disabled: boolean;
}) {
  const { scene } = useEditorState(store);
  const video = useVideoState(engine.store);
  const reading = activeCalibration(scene.calibrations, video.frame, video.frameRate);
  const all = landmarks(setup.pitchLength, setup.pitchWidth);
  const problem = setupProblem(setup);
  const locked = disabled || mode === "mark";
  const top = setup.pitchLength / 2 + 13;
  const error = reading ? fitError(reading) : null;
  const toggle = (id: string) => {
    if (locked) return;
    const chosen = setup.landmarks.includes(id) ? setup.landmarks.filter((l) => l !== id) : setup.landmarks.length < MAX_MARKS ? [...setup.landmarks, id] : setup.landmarks;
    onSetup({ ...setup, landmarks: chosen });
  };
  const number = (key: "pitchLength" | "pitchWidth", label: string, min: number, max: number) => (
    <label className="field">{label}
      <input aria-label={label} type="number" min={min} max={max} step={0.5} value={setup[key]} disabled={locked} onChange={(e) => onSetup({ ...setup, [key]: Math.min(max, Math.max(min, Number(e.target.value) || min)) })} />
    </label>
  );
  return (
    <div className="card pitch-card">
      <div className="label">Pitch reading</div>
      <p className={`pitch-status ${reading ? "on" : ""}`} role="status">
        {reading ? `Pitch read at this moment${reading.wholeVideo ? " · fixed camera" : ""}${error != null && reading.landmarks.length > 4 ? ` · marks agree within ${error.toFixed(1)} m` : ""}` : "Pitch not read at this moment"}
      </p>
      <div className="row" role="group" aria-label="Quick choices">
        {PRESETS.map((preset) => (
          <button key={preset.id} type="button" disabled={locked} className={preset.landmarks.join() === setup.landmarks.join() ? "active" : ""} onClick={() => onSetup({ ...setup, landmarks: preset.landmarks })}>{preset.name}</button>
        ))}
        <button type="button" disabled={locked || !setup.landmarks.length} onClick={() => onSetup({ ...setup, landmarks: [] })}>Clear</button>
      </div>
      <svg className="pitch-diagram" viewBox={`${-setup.pitchWidth / 2 - 4} -4 ${setup.pitchWidth + 8} ${top + 4}`} role="group" aria-label="Pitch points to mark">
        <rect x={-setup.pitchWidth / 2 - 4} y={-4} width={setup.pitchWidth + 8} height={top + 4} rx={2} className="pitch-grass" />
        {pitchMarkings(setup.pitchLength, setup.pitchWidth).map((line, i) => <polyline key={i} points={line.filter((p) => p.y <= top).map((p) => `${p.x},${p.y}`).join(" ")} className="pitch-line" />)}
        {all.map((l) => {
          const order = setup.landmarks.indexOf(l.id);
          const props = { role: "button", tabIndex: locked ? -1 : 0, "aria-label": l.label, "aria-pressed": order >= 0, onClick: () => toggle(l.id), onKeyDown: (e: React.KeyboardEvent) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); toggle(l.id); } } };
          return l.line ? (
            <g key={l.id} {...props} className={`pitch-pick-line ${order >= 0 ? "chosen" : ""}`}>
              <title>{l.label}</title>
              <line x1={l.line.from.x} y1={l.line.from.y} x2={l.line.to.x} y2={l.line.to.y} className="hit" />
              <line x1={l.line.from.x} y1={l.line.from.y} x2={l.line.to.x} y2={l.line.to.y} className="shown" />
              {order >= 0 && <><rect x={l.at.x - 2.6} y={l.at.y - 2.6} width={5.2} height={5.2} rx={1} /><text x={l.at.x} y={l.at.y + 1.2} textAnchor="middle">{order + 1}</text></>}
            </g>
          ) : (
            <g key={l.id} {...props} className={`pitch-point ${order >= 0 ? "chosen" : ""}`}>
              <title>{l.label}</title>
              <circle cx={l.at.x} cy={l.at.y} r={order >= 0 ? 2.6 : 1.7} />
              {order >= 0 && <text x={l.at.x} y={l.at.y + 1.2} textAnchor="middle">{order + 1}</text>}
            </g>
          );
        }).sort((a, b) => Number(a.props.className.includes("pitch-point")) - Number(b.props.className.includes("pitch-point")))}
      </svg>
      <ol className="pitch-steps">{setup.landmarks.map((id) => <li key={id}>{all.find((l) => l.id === id)?.label ?? id}</li>)}</ol>
      {problem && <p className="hint" role="note">{problem}</p>}
      <div className="pitch-sizes">{number("pitchLength", "Pitch length (m)", 90, 120)}{number("pitchWidth", "Pitch width (m)", 45, 90)}</div>
      <label className="field"><span><input type="checkbox" checked={setup.wholeVideo} disabled={locked} onChange={(e) => onSetup({ ...setup, wholeVideo: e.target.checked })} /> Fixed camera (keep this reading for the whole video)</span></label>
      <div className="row">
        <button type="button" className={mode === "mark" ? "active" : "primary"} disabled={disabled || (mode !== "mark" && !!problem)} onClick={() => { engine.pause(); onMode(mode === "mark" ? "off" : "mark"); }}>
          {mode === "mark" ? "Cancel marking" : reading ? "Read pitch again" : `Mark the ${setup.landmarks.length} marks on the video`}
        </button>
      </div>
      {reading && (
        <>
          <div className="row">
            <button type="button" className={mode === "adjust" ? "active" : ""} disabled={disabled} onClick={() => onMode(mode === "adjust" ? "off" : "adjust")}>{mode === "adjust" ? "Done adjusting" : "Adjust points"}</button>
            <button type="button" aria-pressed={grid} className={grid ? "active" : ""} onClick={() => onGrid(!grid)}>{grid ? "Hide pitch lines" : "Show pitch lines"}</button>
          </div>
          <label className="field"><span><input type="checkbox" checked={reading.wholeVideo} disabled={disabled} onChange={(e) => store.apply(saveCalibration({ ...reading, wholeVideo: e.target.checked }))} /> This reading: fixed camera</span></label>
          <div className="row"><button type="button" disabled={disabled} onClick={() => { store.apply(removeCalibration(reading.id)); onMode("off"); }}>Remove this reading</button></div>
        </>
      )}
      <p className="hint">Choose at least four marks you can see in the picture (dots are exact points; a line means any point along it), then click each one on the video in the listed order. Extra marks make the reading more precise. The blue pitch lines must then sit on the painted lines; drag a point if they do not. New ground graphics follow the real camera view, and distance links show metres measured on the grass, at the players' feet.</p>
      <p className="hint">Pitch length and width only matter for the touchlines and halfway line; the boxes, spot and circle are the same on every pitch. A reading belongs to one camera view: when the camera pans or zooms, pause and read the pitch again. Nothing is detected or followed automatically.</p>
    </div>
  );
}
