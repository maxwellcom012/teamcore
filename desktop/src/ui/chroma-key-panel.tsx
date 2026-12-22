import { useState } from "react";
import type { ChromaKeySettings } from "../services/video/chroma-key";
import { samplePitch, type FramePixels, type PitchSample } from "../services/video/pitch-model";

/** Reads a picture at a small size; enough to learn the colours of the pitch. */
export function framePixels(source: CanvasImageSource): FramePixels | null {
  const canvas = document.createElement("canvas");
  canvas.width = 480;
  canvas.height = 270;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) return null;
  context.drawImage(source, 0, 0, canvas.width, canvas.height);
  return { data: context.getImageData(0, 0, canvas.width, canvas.height).data, width: canvas.width, height: canvas.height };
}

export function readPitch(source: CanvasImageSource | null): PitchSample | null {
  if (!source) return null;
  try {
    const pixels = framePixels(source);
    return pixels ? samplePitch([pixels]) : null;
  } catch {
    return null;
  }
}

export function ChromaKeyPanel({
  settings,
  onChange,
  disabled,
  getFrame,
}: {
  settings: ChromaKeySettings;
  onChange: (settings: ChromaKeySettings) => void;
  disabled: boolean;
  getFrame: () => CanvasImageSource | null;
}) {
  const [note, setNote] = useState<string | null>(null);
  const read = (enable: boolean) => {
    const pitch = readPitch(getFrame());
    setNote(pitch ? null : "Not enough pitch in this frame. Move to a wide shot and read it again.");
    onChange({ ...settings, enabled: enable || settings.enabled, pitch: pitch ?? settings.pitch });
  };
  return (
    <div className="card">
      <div className="row spread">
        <div className="label">Draw under players</div>
        <button
          type="button"
          aria-label="Pitch isolation"
          aria-pressed={settings.enabled}
          className={settings.enabled ? "active" : ""}
          disabled={disabled}
          onClick={() => (settings.enabled ? onChange({ ...settings, enabled: false }) : read(true))}
        >
          {settings.enabled ? "On" : "Off"}
        </button>
      </div>
      <p className="hint">Ground drawings sit on the pitch and pass behind the players. Your original video file is never changed.</p>
      <button type="button" className="wide-action" disabled={disabled} onClick={() => read(false)}>
        {settings.pitch ? "Read this pitch again" : "Read this pitch"}
      </button>
      <p className="hint">
        {settings.pitch
          ? "Learned from the pitch area of this video only: mowing stripes, shade and worn patches are pitch; heads, legs and boots stay with their player."
          : "The pitch is read automatically when you switch this on. Read it again after a big change of light or camera."}
      </p>
      {note && <p className="notice error" role="alert">{note}</p>}
      {settings.enabled && (
        <>
          <label className="range-label">
            Pitch removal
            <input aria-label="Pitch removal" type="range" min="0.9" max="0.995" step="0.005" value={settings.sensitivity} onChange={(event) => onChange({ ...settings, sensitivity: Number(event.target.value) })} />
          </label>
          <label className="range-label">
            Edge softness
            <input aria-label="Edge softness" type="range" min="0.06" max="0.6" step="0.02" value={settings.softness} onChange={(event) => onChange({ ...settings, softness: Number(event.target.value) })} />
          </label>
          <label className="range-label">
            Green edge reflection {Math.round(settings.despill * 100)}%
            <input aria-label="Green edge reflection" type="range" min="0" max="1" step="0.05" value={settings.despill} onChange={(event) => onChange({ ...settings, despill: Number(event.target.value) })} />
          </label>
          <p className="hint">Removes green reflection only from soft player edges; solid kit colours stay unchanged. Set to 0 for no colour correction.</p>
          <div className="label" style={{ marginTop: 12 }}>Edge tighten</div>
          <div className="row" role="radiogroup" aria-label="Edge tighten">
            {[["Off", 0], ["1 px", 1], ["2 px", 2]].map(([label, value]) => (
              <button key={label} type="button" role="radio" aria-checked={settings.tighten === value} className={settings.tighten === value ? "active" : ""} onClick={() => onChange({ ...settings, tighten: value as number })}>{label}</button>
            ))}
          </div>
          <div className="label" style={{ marginTop: 12 }}>Clean-up</div>
          <div className="row" role="radiogroup" aria-label="Clean-up">
            {[["Off", 0], ["Normal", 1], ["Strong", 2]].map(([label, value]) => (
              <button key={label} type="button" role="radio" aria-checked={settings.cleanup === value} className={settings.cleanup === value ? "active" : ""} onClick={() => onChange({ ...settings, cleanup: value as number })}>{label}</button>
            ))}
          </div>
          <p className="hint">Lower the removal if a kit fades; raise it if patches of pitch stay in front. Tighten the edge if a thin green rim shows around players. Strong clean-up removes more specks but can drop a far-away ball.</p>
        </>
      )}
    </div>
  );
}
