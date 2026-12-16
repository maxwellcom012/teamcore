import type { ChromaKeySettings } from "../services/video/chroma-key";

export function ChromaKeyPanel({
  settings,
  onChange,
  disabled,
}: {
  settings: ChromaKeySettings;
  onChange: (settings: ChromaKeySettings) => void;
  disabled: boolean;
}) {
  return (
    <div className="card">
      <div className="row spread">
        <div className="label">Grass chroma key (GPU)</div>
        <button
          type="button"
          className={settings.enabled ? "active" : ""}
          disabled={disabled}
          onClick={() => onChange({ ...settings, enabled: !settings.enabled })}
        >
          {settings.enabled ? "On" : "Off"}
        </button>
      </div>
      <p className="hint">Ground drawings sit on the grass and behind players. Green kits may also become transparent.</p>
      {settings.enabled && (
        <>
          <label className="range-label">
            Key strength
            <input
              aria-label="Chroma key strength"
              type="range"
              min="0.015"
              max="0.12"
              step="0.005"
              value={settings.threshold}
              onChange={(event) => onChange({ ...settings, threshold: Number(event.target.value) })}
            />
          </label>
          <label className="range-label">
            Edge softness
            <input
              aria-label="Chroma edge softness"
              type="range"
              min="0.02"
              max="0.16"
              step="0.005"
              value={settings.softness}
              onChange={(event) => onChange({ ...settings, softness: Number(event.target.value) })}
            />
          </label>
        </>
      )}
    </div>
  );
}
