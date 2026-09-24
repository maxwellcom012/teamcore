import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import type { StudioRuntime } from "../runtime";
import type {
  LocalMediaFile,
  MediaProcessorStatus,
  SegmentationAvailability,
  StudioSession,
  TelestrationScene,
  VideoEngine,
} from "../core/contracts";
import { createElementVideoEngine } from "../services/video/element-video-engine";
import { mediaKey } from "../services/video/media-index";
import { createStillExportEngine } from "../services/export/still-export";
import { formatClock } from "../core/video/timecode";
import { FrameRatePanel, PeriodPanel, Timeline, Transport, useVideoState, usePlayerShortcuts, Viewer } from "./player";

export function Studio({
  runtime,
  session,
  onSignOut,
}: {
  runtime: StudioRuntime;
  session: StudioSession;
  onSignOut: () => void;
}) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const shellRef = useRef<HTMLDivElement | null>(null);
  const sizeRef = useRef({ width: 0, height: 0 });
  const [engine, setEngine] = useState<VideoEngine | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [availability, setAvailability] = useState<SegmentationAvailability | null>(null);
  const [processor, setProcessor] = useState<MediaProcessorStatus | null>(null);
  const [freezeMs, setFreezeMs] = useState(1000);
  const [fullscreen, setFullscreen] = useState(false);
  const recent = useSyncExternalStore(runtime.mediaIndex.subscribe, () => runtime.mediaIndex.list());

  useEffect(() => {
    void runtime.segmentation.availability().then(setAvailability);
    void runtime.mediaProcessor.status().then(setProcessor);
  }, [runtime]);

  // One engine per video element; its store lives outside React.
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    const created = createElementVideoEngine(video, runtime.logger);
    setEngine(created);
    return () => created.close();
  }, [runtime]);

  const file = engine ? engine.store.get().file : null;
  const scene = useMemo<TelestrationScene>(
    () => ({ id: "scene-draft", clipPath: file?.path ?? "", shapes: [], updatedAt: new Date().toISOString() }),
    [file],
  );

  // Telestration redraws from the engine's exact frame clock, once per animation frame.
  const redraw = useCallback(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!engine || !canvas || !ctx) return;
    const { width, height } = sizeRef.current;
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    const result = runtime.telestration.draw(ctx, {
      scene,
      timeSeconds: engine.frameClock().timeSeconds,
      masks: [],
      occlusionEnabled: true,
      size: { width, height },
    });
    if (!result.ok) setError(result.error.userMessage);
  }, [engine, runtime, scene]);

  useEffect(() => {
    if (!engine) return;
    let raf: number | null = null;
    const schedule = () => {
      if (raf == null) raf = requestAnimationFrame(() => ((raf = null), redraw()));
    };
    schedule();
    const unsubscribe = engine.store.subscribe(schedule);
    return () => {
      unsubscribe();
      if (raf != null) cancelAnimationFrame(raf);
    };
  }, [engine, redraw]);

  const onSize = useCallback(
    (size: { width: number; height: number }) => {
      sizeRef.current = size;
      redraw();
    },
    [redraw],
  );

  // Keep the local index in step with the engine (marks, fps, last position).
  useEffect(() => {
    if (!engine) return;
    let lastWrite = 0;
    let prev = engine.store.get();
    return engine.store.subscribe((state) => {
      if (state.status !== "ready" || !state.file) return;
      const key = mediaKey(state.file);
      const changed =
        state.periodMarks !== prev.periodMarks ||
        state.frameRate !== prev.frameRate ||
        (state.playing !== prev.playing && !state.playing);
      prev = state;
      if (!changed && Date.now() - lastWrite < 2000) return;
      lastWrite = Date.now();
      runtime.mediaIndex.patch(key, {
        periodMarks: state.periodMarks,
        frameRate: state.frameRate,
        frameRateSource: state.frameRateSource,
        lastPositionSeconds: state.currentTime,
      });
    });
  }, [engine, runtime]);

  useEffect(() => {
    const flush = () => void runtime.mediaIndex.flush();
    window.addEventListener("beforeunload", flush);
    return () => window.removeEventListener("beforeunload", flush);
  }, [runtime]);

  const openMedia = async (picked: LocalMediaFile) => {
    if (!engine) return;
    setError(null);
    const opened = await engine.open(picked);
    if (!opened.ok) {
      setError(opened.error.userMessage);
      return;
    }
    const key = mediaKey(picked);
    const known = runtime.mediaIndex.get(key);
    if (known) {
      if (known.frameRateSource !== "assumed") engine.setFrameRate(known.frameRate, known.frameRateSource);
      for (const [id, t] of Object.entries(known.periodMarks)) engine.setPeriodMark(id as never, t);
      if (known.lastPositionSeconds > 0) await engine.seek(known.lastPositionSeconds);
    }
    const state = engine.store.get();
    runtime.mediaIndex.upsert({
      key,
      path: picked.path,
      name: picked.name,
      sizeBytes: picked.sizeBytes ?? null,
      modifiedAt: picked.modifiedAt ?? null,
      durationSeconds: state.durationSeconds,
      width: state.width,
      height: state.height,
      frameRate: state.frameRate,
      frameRateSource: state.frameRateSource,
      periodMarks: state.periodMarks,
      lastPositionSeconds: state.currentTime,
      lastOpenedAt: new Date().toISOString(),
    });
  };

  const openFile = async () => {
    const picked = await runtime.shell.pickVideoFile();
    if (!picked.ok) return setError(picked.error.userMessage);
    if (picked.value) await openMedia(picked.value);
  };

  const reopen = async (path: string) => {
    const picked = await runtime.shell.openPath(path);
    if (!picked.ok) return setError(picked.error.userMessage);
    await openMedia(picked.value);
  };

  const toggleFullscreen = useCallback(async () => {
    const next = !fullscreen;
    const result = await runtime.shell.setFullscreen(shellRef.current, next);
    if (result.ok) setFullscreen(next);
    else setError(result.error.userMessage);
  }, [fullscreen, runtime]);

  useEffect(() => {
    const sync = () => {
      if (!runtime.native) setFullscreen(document.fullscreenElement != null);
    };
    document.addEventListener("fullscreenchange", sync);
    return () => document.removeEventListener("fullscreenchange", sync);
  }, [runtime]);

  usePlayerShortcuts(engine, freezeMs, () => void toggleFullscreen());

  const exporter = useMemo(
    () => createStillExportEngine(runtime.telestration, () => engine?.frameSource() ?? null),
    [runtime, engine],
  );

  const exportStill = async () => {
    if (!engine) return;
    const size = { width: engine.store.get().width, height: engine.store.get().height };
    const clock = engine.frameClock();
    const result = await exporter.exportStill({ scene, timeSeconds: clock.timeSeconds, masks: [], occlusionEnabled: true, size });
    if (!result.ok) return setError(result.error.userMessage);
    const saved = await runtime.shell.writeBinary(`exports/frame-${clock.frame}.png`, result.value.bytes ?? new Uint8Array());
    if (!saved.ok) setError(saved.error.userMessage);
    else runtime.logger.info("Exported still", { path: saved.value, frame: clock.frame });
  };

  const capabilities = runtime.shell.capabilities();

  return (
    <div className={`shell ${fullscreen ? "theater" : ""}`} ref={shellRef}>
      <header className="topbar">
        <span className="brand">TeamCore Studio</span>
        <button type="button" onClick={() => void openFile()} disabled={!engine}>
          Open local video
        </button>
        <span className="spacer" />
        <span style={{ fontSize: 11, color: "var(--muted)" }}>{session.email ?? session.userId}</span>
        <button type="button" onClick={onSignOut}>
          Sign out
        </button>
      </header>

      <div className="body">
        <aside className="sidebar">
          {engine && <ClipCard engine={engine} />}
          {engine && <PeriodPanel engine={engine} />}
          {engine && <FrameRatePanel engine={engine} />}

          <div className="card">
            <div className="label">Recent videos</div>
            {recent.length === 0 ? (
              <p className="hint">Videos you open are remembered here with their halves and last position.</p>
            ) : (
              recent.slice(0, 8).map((entry) => (
                <div className="recent" key={entry.key}>
                  <button
                    type="button"
                    disabled={!runtime.shell.canReopenByPath()}
                    onClick={() => void reopen(entry.path)}
                    title={runtime.shell.canReopenByPath() ? entry.path : "Pick the file again in the browser preview"}
                  >
                    {entry.name}
                  </button>
                  <span className="muted">
                    {formatClock(entry.lastPositionSeconds)} / {formatClock(entry.durationSeconds)}
                  </span>
                </div>
              ))
            )}
          </div>

          <div className="card">
            <div className="label">Player isolation</div>
            {availability?.available ? (
              <p className="notice">
                Connected: {availability.modelId ?? "segmentation service"} ({availability.runtime})
              </p>
            ) : (
              <p className="notice warn">
                {availability?.reason ?? "Automatic player isolation is not connected yet. Draw a manual player mask instead."}
              </p>
            )}
          </div>

          <div className="card">
            <div className="label">Export</div>
            <div className="row">
              <button type="button" onClick={() => void exportStill()} disabled={!file}>
                Export still
              </button>
              <button type="button" disabled title={processor?.reason ?? "Needs the video processor"}>
                Export video
              </button>
            </div>
          </div>

          {error && <p className="notice error">{error}</p>}
          {engine && <EngineError engine={engine} />}
        </aside>

        <main className="stage">
          <Viewer engine={engine ?? PLACEHOLDER} videoRef={videoRef} canvasRef={canvasRef} onSize={onSize}>
            {!file && (
              <div className="empty">
                <div>Open a match video from this computer to start.</div>
                <div className="muted">Large files stream from disk — nothing is copied into memory.</div>
              </div>
            )}
          </Viewer>
          {engine && (
            <div className="controls">
              <Timeline engine={engine} />
              <Transport
                engine={engine}
                fullscreen={fullscreen}
                onFullscreen={() => void toggleFullscreen()}
                freezeMs={freezeMs}
                onFreezeMs={setFreezeMs}
              />
            </div>
          )}
        </main>
      </div>

      <footer className="statusbar">
        <span className={`dot ${runtime.native ? "on" : ""}`} />
        {runtime.native ? "Desktop window" : "Browser preview"}
        <span>·</span>
        <span>Local files {capabilities.localFileAccess ? "ready" : "unavailable"}</span>
        <span>·</span>
        <span>Video processing {processor?.available ? `ready (${processor.version ?? "FFmpeg"})` : "not installed"}</span>
        <span>·</span>
        <span>Pending uploads {runtime.sync.pendingCount()}</span>
      </footer>
    </div>
  );
}

function ClipCard({ engine }: { engine: VideoEngine }) {
  const state = useVideoState(engine.store);
  return (
    <div className="card">
      <div className="label">Clip</div>
      {state.file && state.status === "ready" ? (
        <p style={{ fontSize: 12, margin: 0, lineHeight: 1.6 }}>
          {state.file.name}
          <br />
          {state.width}×{state.height} · {formatClock(state.durationSeconds)}
          {state.file.sizeBytes ? ` · ${state.file.sizeBytes >= 1024 ** 3 ? `${(state.file.sizeBytes / 1024 ** 3).toFixed(2)} GB` : `${Math.round(state.file.sizeBytes / 1024 ** 2)} MB`}` : ""}
        </p>
      ) : (
        <p className="hint">{state.status === "loading" ? "Reading video…" : "No video open yet."}</p>
      )}
    </div>
  );
}

function EngineError({ engine }: { engine: VideoEngine }) {
  const state = useVideoState(engine.store);
  return state.error ? <p className="notice error">{state.error}</p> : null;
}

/** Inert engine so the viewer (and its <video>) can mount before the real engine exists. */
const PLACEHOLDER: VideoEngine = (() => {
  const store = { get: () => INERT, set: () => undefined, subscribe: () => () => undefined };
  return new Proxy({ store } as unknown as VideoEngine, {
    get: (target, prop) => (prop === "store" ? store : () => undefined),
  });
})();
import { INITIAL_VIDEO_STATE as INERT } from "../core/video/video-store";
