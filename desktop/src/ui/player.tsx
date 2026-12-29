import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
  type RefObject,
} from "react";
import type { VideoEngine, VideoState, VideoStore } from "../core/contracts";
import { periodAt, periodRanges, scopeWindow, PERIOD_LABEL } from "../core/video/periods";
import { formatClock, formatTimecode, frameCount } from "../core/video/timecode";
import { PLAYBACK_RATES } from "../services/video/element-video-engine";
import { selectVideo, shallowEqual, viewerVideo, transportVideo, frameRateVideo } from "../core/video/selection";
import type { AppSettings } from "../core/settings/model";
import { APP_DEFAULTS } from "../core/settings/model";
import { StudioIcon } from "./studio-icon";

/** React reads the engine store; it never owns playback state. */
export function useVideoState(store: VideoStore): VideoState {
  return useSyncExternalStore(store.subscribe, store.get, store.get);
}

export function useVideoSelection<T extends object>(store: VideoStore, selector: (state: VideoState) => T): T {
  const selection = useMemo(() => selectVideo(store, selector, shallowEqual), [store, selector]);
  return useSyncExternalStore(selection.subscribe, selection.get, selection.get);
}

export const FREEZE_OPTIONS = [500, 1000, 2000, 3000, 5000] as const;

/** Largest box with the video's aspect ratio that fits the viewer. */
function useFitBox(ref: RefObject<HTMLElement | null>, aspect: number) {
  const [box, setBox] = useState({ width: 0, height: 0 });
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const update = () => {
      const w = el.clientWidth;
      const h = el.clientHeight;
      const a = aspect > 0 ? aspect : 16 / 9;
      const width = Math.min(w, h * a);
      setBox({ width: Math.floor(width), height: Math.floor(width / a) });
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(el);
    return () => observer.disconnect();
  }, [ref, aspect]);
  return box;
}

export function Viewer({
  engine,
  videoRef,
  overlay,
  tracking,
  onSize,
  children,
}: {
  engine: VideoEngine;
  videoRef: RefObject<HTMLVideoElement | null>;
  /** Interactive annotation editor, placed over the video inside the zoomed frame. */
  overlay?: ReactNode;
  tracking?: ReactNode;
  onSize: (size: { width: number; height: number }) => void;
  children?: ReactNode;
}) {
  const state = useVideoSelection(engine.store, viewerVideo);
  const viewerRef = useRef<HTMLDivElement | null>(null);
  const box = useFitBox(viewerRef, state.width && state.height ? state.width / state.height : 16 / 9);
  const drag = useRef<{ x: number; y: number; zx: number; zy: number } | null>(null);

  useEffect(() => onSize(box), [box, onSize]);

  // Wheel zoom anchored on the pointer (native listener: must be non-passive).
  useEffect(() => {
    const el = viewerRef.current;
    if (!el) return;
    const onWheel = (event: WheelEvent) => {
      if (engine.store.get().status !== "ready") return;
      event.preventDefault();
      const rect = el.getBoundingClientRect();
      const { zoom } = engine.store.get();
      const next = Math.min(8, Math.max(1, zoom.scale * Math.exp(-event.deltaY * 0.0015)));
      const cx = (event.clientX - rect.left) / rect.width - 0.5;
      const cy = (event.clientY - rect.top) / rect.height - 0.5;
      engine.setZoom({
        scale: next,
        x: cx - (next * (cx - zoom.x)) / zoom.scale,
        y: cy - (next * (cy - zoom.y)) / zoom.scale,
      });
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [engine]);

  const onPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    // Pan with the middle mouse button or Alt+drag so drawing tools keep the left button.
    if (state.zoom.scale <= 1 || !(event.button === 1 || event.altKey)) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = { x: event.clientX, y: event.clientY, zx: state.zoom.x, zy: state.zoom.y };
  };
  const onPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const start = drag.current;
    const el = viewerRef.current;
    if (!start || !el) return;
    engine.setZoom({
      scale: engine.store.get().zoom.scale,
      x: start.zx + (event.clientX - start.x) / el.clientWidth,
      y: start.zy + (event.clientY - start.y) / el.clientHeight,
    });
  };
  const endDrag = () => {
    drag.current = null;
  };

  const { scale, x, y } = state.zoom;
  return (
    <div
      ref={viewerRef}
      role="region" aria-label="Video monitor" data-context="video" className={`viewer ${scale > 1 ? "zoomed" : ""}`}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
    >
      <div
        className="frame"
        style={{
          width: box.width,
          height: box.height,
          transform: `translate(${x * 100}%, ${y * 100}%) scale(${scale})`,
        }}
      >
        <video ref={videoRef} playsInline preload="metadata" />
        <div className="overlay">{overlay}{tracking}</div>
      </div>
      {state.frozen && <div className="badge freeze">FREEZE</div>}
      {scale > 1 && <div className="badge zoom">{scale.toFixed(1)}×</div>}
      {state.status === "loading" && <div className="empty">Reading video…</div>}
      {children}
    </div>
  );
}

export function Timeline({ engine }: { engine: VideoEngine }) {
  const state = useVideoState(engine.store);
  const trackRef = useRef<HTMLDivElement | null>(null);
  const window = scopeWindow(state.scope, state.periodMarks, state.durationSeconds);
  const span = Math.max(0.001, window.end - window.start);
  const pct = (t: number) => `${Math.min(100, Math.max(0, ((t - window.start) / span) * 100))}%`;
  const [hover, setHover] = useState<number | null>(null);

  const timeFromEvent = (event: ReactPointerEvent<HTMLDivElement>) => {
    const rect = trackRef.current!.getBoundingClientRect();
    const f = Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width));
    return window.start + f * span;
  };

  const disabled = state.status !== "ready";
  return (
    <div className="timeline">
      <span className="tc">{formatClock(state.currentTime)}</span>
      <div
        ref={trackRef}
        className={`track ${disabled ? "disabled" : ""}`}
        role="slider"
        aria-label="Timeline"
        aria-valuemin={window.start}
        aria-valuemax={window.end}
        aria-valuenow={state.currentTime}
        onPointerDown={(event) => {
          if (disabled) return;
          event.currentTarget.setPointerCapture(event.pointerId);
          engine.scrub(timeFromEvent(event));
        }}
        onPointerMove={(event) => {
          if (disabled) return;
          setHover(timeFromEvent(event));
          if (engine.store.get().scrubbing) engine.scrub(timeFromEvent(event));
        }}
        onPointerLeave={() => setHover(null)}
        onPointerUp={() => void engine.endScrub()}
        onPointerCancel={() => void engine.endScrub()}
      >
        <div className="buffered" style={{ width: pct(state.bufferedEnd) }} />
        <div className="played" style={{ width: pct(state.currentTime) }} />
        {state.scope === "full" &&
          periodRanges(state.periodMarks, state.durationSeconds).map((range) => (
            <div key={range.id} className="mark" style={{ left: pct(range.startSeconds) }} title={range.label} />
          ))}
        <div className="head" style={{ left: pct(state.currentTime) }} />
        {hover != null && (
          <div className="hover" style={{ left: pct(hover) }}>
            {formatClock(hover)}
          </div>
        )}
      </div>
      <span className="tc">{formatClock(window.end)}</span>
    </div>
  );
}

export function Transport({
  engine,
  onFullscreen,
  fullscreen,
  freezeMs,
  onFreezeMs,
  preferences = APP_DEFAULTS,
}: {
  engine: VideoEngine;
  onFullscreen: () => void;
  fullscreen: boolean;
  freezeMs: number;
  onFreezeMs: (ms: number) => void;
  preferences?: AppSettings;
}) {
  const state = useVideoSelection(engine.store, transportVideo);
  const off = state.status !== "ready" || state.switchingSource;
  const zoomBy = (factor: number) =>
    engine.setZoom({ ...state.zoom, scale: state.zoom.scale * factor });

  return (
    <div className="transport">
      <div className="side">
        <TransportReadout engine={engine} display={preferences.timeDisplay} />
        <div className="group segmented rates" role="group" aria-label="Playback speed">
          {PLAYBACK_RATES.map((rate) => (
            <button key={rate} type="button" disabled={off} className={state.rate === rate ? "active" : ""} onClick={() => engine.setRate(rate)}>
              {rate}×
            </button>
          ))}
        </div>
      </div>

      <div className="group main">
        <button type="button" disabled={off} onClick={() => void engine.stepSeconds(-preferences.seekSeconds)} title={`Back ${preferences.seekSeconds} s (Shift+←)`}>
          −{preferences.seekSeconds}s
        </button>
        <button type="button" disabled={off} aria-label="Previous frame" onClick={() => void engine.stepFrames(-preferences.frameStep)} title="Previous frame (←)">
          <StudioIcon name="stepBack" size={17} />
        </button>
        <button type="button" className="primary play" disabled={off} aria-label={state.playing ? "Pause" : "Play"} onClick={() => void engine.togglePlay()} title="Play / pause (Space)">
          <StudioIcon name={state.playing ? "pause" : "play"} size={19} />
        </button>
        <button type="button" disabled={off} aria-label="Next frame" onClick={() => void engine.stepFrames(preferences.frameStep)} title="Next frame (→)">
          <StudioIcon name="stepForward" size={17} />
        </button>
        <button type="button" disabled={off} onClick={() => void engine.stepSeconds(preferences.seekSeconds)} title={`Forward ${preferences.seekSeconds} s (Shift+→)`}>
          +{preferences.seekSeconds}s
        </button>
      </div>

      <div className="side right">
        <div className="group">
          <button type="button" disabled={off} className={state.frozen ? "active" : ""} onClick={() => (state.frozen ? engine.unfreeze() : engine.freeze(freezeMs))} title="Hold this frame for a moment while watching (S)">
            Freeze
          </button>
          <select aria-label="Freeze length" value={freezeMs} onChange={(e) => onFreezeMs(Number(e.target.value))}>
            {FREEZE_OPTIONS.map((ms) => <option key={ms} value={ms}>{ms / 1000}s</option>)}
          </select>
        </div>
        <div className="group">
          <button type="button" disabled={off} aria-label="Zoom out" onClick={() => zoomBy(1 / 1.25)} title="Zoom out (−)">
            −
          </button>
          <button type="button" disabled={off} onClick={() => engine.setZoom({ scale: 1, x: 0, y: 0 })} title="Reset zoom (0)">
            {state.zoom.scale.toFixed(1)}×
          </button>
          <button type="button" disabled={off} aria-label="Zoom in" onClick={() => zoomBy(1.25)} title="Zoom in (+)">
            +
          </button>
          <button type="button" aria-label={fullscreen ? "Exit full screen" : "Full screen"} onClick={onFullscreen} title="Full screen (F)">
            <StudioIcon name="fullscreen" size={16} />
          </button>
        </div>
      </div>
    </div>
  );
}

export function PeriodPanel({ engine }: { engine: VideoEngine }) {
  const state = useVideoState(engine.store);
  const off = state.status !== "ready" || state.switchingSource;
  const current = periodAt(state.currentTime, state.periodMarks, state.durationSeconds);
  const ids = ["first_half", "second_half", "extra_time_first", "extra_time_second"] as const;

  return (
    <div className="card">
      <div className="label">Halves / periods</div>
      <div className="row">
        <button
          type="button"
          disabled={off}
          className={state.scope === "full" ? "active" : ""}
          onClick={() => void engine.selectScope("full")}
        >
          Full video
        </button>
        {ids.map((id) => (
          <button
            key={id}
            type="button"
            disabled={off || state.periodMarks[id] == null}
            className={state.scope === id ? "active" : ""}
            onClick={() => void engine.selectScope(id)}
          >
            {PERIOD_LABEL[id]}
          </button>
        ))}
      </div>
      <p className="hint">Mark each kick-off at the current frame:</p>
      {ids.map((id) => (
        <div className="period-row" key={id}>
          <span>{PERIOD_LABEL[id]}</span>
          <span className="muted">
            {state.periodMarks[id] != null ? formatClock(state.periodMarks[id]!) : "—"}
          </span>
          <button type="button" disabled={off} onClick={() => engine.setPeriodMark(id, state.currentTime)}>
            Set
          </button>
          {state.periodMarks[id] != null && (
            <button type="button" onClick={() => engine.setPeriodMark(id, null)} aria-label={`Clear ${PERIOD_LABEL[id]}`}>
              ×
            </button>
          )}
        </div>
      ))}
      {current && <p className="hint">Now in: {PERIOD_LABEL[current]}</p>}
    </div>
  );
}

export function FrameRatePanel({ engine }: { engine: VideoEngine }) {
  const state = useVideoSelection(engine.store, frameRateVideo);
  const sourceLabel = {
    assumed: "assumed — play a few seconds to measure",
    measured: "measured from playback",
    probed: "read from the file",
    manual: "set manually",
  }[state.frameRateSource];
  return (
    <div className="card">
      <div className="label">Frame rate</div>
      <p className="hint">
        {state.frameRate} fps · {sourceLabel}
      </p>
      <div className="row">
        {[25, 29.97, 30, 50, 60].map((fps) => (
          <button
            key={fps}
            type="button"
            disabled={state.status !== "ready"}
            className={state.frameRate === fps ? "active" : ""}
            onClick={() => engine.setFrameRate(fps, "manual")}
          >
            {fps}
          </button>
        ))}
      </div>
    </div>
  );
}

/** Keyboard shortcuts for the whole player; ignored while typing. */
export function usePlayerShortcuts(
  engine: VideoEngine | null,
  freezeMs: number,
  toggleFullscreen: () => void,
  preferences: AppSettings = APP_DEFAULTS,
) {
  const handler = useCallback(
    (event: KeyboardEvent) => {
      if (!engine || engine.store.get().status !== "ready") return;
      const target = event.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.tagName === "SELECT" || target.closest('dialog, [role="dialog"]') || target.isContentEditable)) return;
      const zoom = engine.store.get().zoom;
      switch (event.key) {
        case " ":
          event.preventDefault();
          void engine.togglePlay();
          break;
        case "ArrowLeft":
          event.preventDefault();
          void (event.shiftKey ? engine.stepSeconds(-preferences.seekSeconds) : engine.stepFrames(-preferences.frameStep));
          break;
        case "ArrowRight":
          event.preventDefault();
          void (event.shiftKey ? engine.stepSeconds(preferences.seekSeconds) : engine.stepFrames(preferences.frameStep));
          break;
        case "s":
        case "S":
          if (engine.store.get().frozen) engine.unfreeze();
          else engine.freeze(freezeMs);
          break;
        case "f":
        case "F":
          toggleFullscreen();
          break;
        case "+":
        case "=":
          engine.setZoom({ ...zoom, scale: zoom.scale * 1.25 });
          break;
        case "-":
          engine.setZoom({ ...zoom, scale: zoom.scale / 1.25 });
          break;
        case "0":
          engine.setZoom({ scale: 1, x: 0, y: 0 });
          break;
      }
    },
    [engine, freezeMs, toggleFullscreen, preferences],
  );
  useEffect(() => {
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [handler]);
}

function TransportReadout({ engine, display }: { engine: VideoEngine; display: AppSettings['timeDisplay'] }) {
  const state = useVideoState(engine.store);
  const total = frameCount(state.durationSeconds, state.frameRate);
  return <div className="readout" aria-live="off"><strong>{display === 'clock' ? formatClock(state.currentTime) : formatTimecode(state.currentTime, state.frameRate)}</strong><span>Frame {state.frame.toLocaleString()} / {Math.max(0, total - 1).toLocaleString()}</span></div>;
}
