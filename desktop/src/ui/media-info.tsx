import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import type { MediaIndexEntry } from "../services/video/media-index";
import type { ProxyJob } from "../core/proxy/model";
import type { MediaStatusInfo } from "../core/proxy/status";
import { formatClock } from "../core/video/timecode";

const size = (bytes: number | null | undefined) => bytes == null ? "Unknown" : bytes < 1024 ** 3 ? `${(bytes / 1024 ** 2).toFixed(1)} MiB` : `${(bytes / 1024 ** 3).toFixed(2)} GiB`;
const RATE_SOURCE = { assumed: "assumed", measured: "measured from playback", probed: "read from the file", manual: "set manually" } as const;

/** Everything the library knows about one match video and its proxy. Read-only. */
export function MediaInfo({ entry, status, clips, proxy, onClose }: { entry: MediaIndexEntry; status: MediaStatusInfo; clips: number; proxy: ProxyJob | null; onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    ref.current?.querySelector<HTMLButtonElement>("button")?.focus();
    const key = (e: KeyboardEvent) => { e.stopImmediatePropagation(); if (e.key === "Escape") { e.preventDefault(); onClose(); } };
    window.addEventListener("keydown", key, true);
    return () => window.removeEventListener("keydown", key, true);
  }, [onClose]);
  return createPortal(<div className="studio-confirm-back" onPointerDown={e => { if (e.target === e.currentTarget) onClose(); }}>
    <div className="studio-confirm media-info" ref={ref} role="dialog" aria-modal="true" aria-label={`Media information for ${entry.name}`}>
      <h2>{entry.name}</h2>
      <dl className="settings-details">
        <dt>Original file</dt><dd className="path">{entry.path}</dd>
        <dt>Size</dt><dd>{size(entry.sizeBytes)}</dd>
        <dt>Duration</dt><dd>{formatClock(entry.durationSeconds)}</dd>
        <dt>Picture</dt><dd>{entry.width} × {entry.height}</dd>
        <dt>Frame rate</dt><dd>{entry.frameRate} fps · {RATE_SOURCE[entry.frameRateSource]}</dd>
        <dt>Clips cut from it</dt><dd>{clips}</dd>
        <dt>Last opened</dt><dd>{entry.lastOpenedAt ? new Date(entry.lastOpenedAt).toLocaleString() : "—"}</dd>
        <dt>Status</dt><dd><span className={`status-chip ${status.status}`}>{status.label}</span></dd>
        {proxy?.output && <><dt>Proxy file</dt><dd className="path">{proxy.output.path}</dd><dt>Proxy size</dt><dd>{size(proxy.output.sizeBytes)} · {proxy.output.width} × {proxy.output.height}</dd></>}
      </dl>
      <p className="hint">Clips, drawings and export always use the original file. A proxy is only a lighter copy for smooth preview.</p>
      <div className="row"><button type="button" className="cancel" onClick={onClose}>Close</button></div>
    </div>
  </div>, document.fullscreenElement ?? document.body);
}
