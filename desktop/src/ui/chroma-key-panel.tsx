import { useState } from "react";
import { sampleGrass, type ChromaKeySettings, type GrassSample } from "../services/video/chroma-key";

/** Reads the current frame at a small size and returns this pitch's grass colour. */
function sampleFrame(source: CanvasImageSource | null): GrassSample | null {
  if (!source) return null;
  const canvas = document.createElement("canvas");
  canvas.width = 480;
  canvas.height = 270;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) return null;
  context.drawImage(source, 0, 0, canvas.width, canvas.height);
  return sampleGrass(context.getImageData(0, 0, canvas.width, canvas.height).data);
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
  const match = () => {
    try {
      const sample = sampleFrame(getFrame());
      if (!sample) return setNote("Not enough grass in this frame. Move to a wide shot of the pitch and try again.");
      setNote(null);
      onChange({ ...settings, enabled: true, keyColor: sample.color, tolerance: sample.tolerance });
    } catch {
      setNote("This frame could not be read.");
    }
  };
  const swatch = settings.keyColor ? `rgb(${settings.keyColor.map((v) => Math.round(v * 255)).join(" ")})` : null;
  return (
    <div className="card">
      <div className="row spread">
        <div className="label">Draw under players</div>
        <button
          type="button"
          aria-label="Grass isolation"
          aria-pressed={settings.enabled}
          className={settings.enabled ? "active" : ""}
          disabled={disabled}
          onClick={() => onChange({ ...settings, enabled: !settings.enabled })}
        >
          {settings.enabled ? "On" : "Off"}
        </button>
      </div>
      <p className="hint">Removes the grass so ground drawings sit on the pitch and behind the players.</p>
      <button type="button" className="wide-action" disabled={disabled} onClick={match}>
        {swatch && <span className="swatch" style={{ background: swatch }} />}
        {settings.keyColor ? "Re-match this pitch" : "Match this pitch"}
      </button>
      <p className="hint">
        {settings.keyColor
          ? "Using the grass colour of this pitch. Re-match after a big change of light or camera."
          : "Pause on a wide shot and match the pitch for a cleaner result than the generic green."}
      </p>
      {note && <p className="notice error" role="alert">{note}</p>}
      {settings.enabled && (
        <>
          {settings.keyColor ? (
            <label className="range-label">
              Grass range
              <input aria-label="Grass colour range" type="range" min="0.04" max="0.3" step="0.005" value={settings.tolerance} onChange={(event) => onChange({ ...settings, tolerance: Number(event.target.value) })} />
            </label>
          ) : (
            <label className="range-label">
              Key strength
              <input aria-label="Chroma key strength" type="range" min="0.015" max="0.12" step="0.005" value={settings.threshold} onChange={(event) => onChange({ ...settings, threshold: Number(event.target.value) })} />
            </label>
          )}
          <label className="range-label">
            Edge softness
            <input aria-label="Chroma edge softness" type="range" min="0.02" max="0.16" step="0.005" value={settings.softness} onChange={(event) => onChange({ ...settings, softness: Number(event.target.value) })} />
          </label>
          {settings.keyColor && <button type="button" disabled={disabled} onClick={() => onChange({ ...settings, keyColor: null })}>Use generic green</button>}
          <p className="hint">The range is set from this pitch automatically. Narrow it if a green kit fades; widen it if patches of grass stay in front.</p>
        </>
      )}
    </div>
  );
}
