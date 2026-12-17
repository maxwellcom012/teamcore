import { flushSync } from "react-dom";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import type { StudioRuntime } from "../runtime";
import type {
  ExportVideoRequest,
  ExportedArtifact,
  ExportQuality,
  LocalMediaFile,
  MediaProcessorStatus,
  StudioSession,
  VideoEngine,
} from "../core/contracts";
import { fail, StudioError } from "../core/errors";
import { createElementVideoEngine } from "../services/video/element-video-engine";
import { captureAnnotatedVideo, exportDimensions, exportRangeError } from "../services/export/video-export";
import { createChromaKeyForeground, DEFAULT_CHROMA_KEY } from "../services/video/chroma-key";
import { addSequenceClip, sequenceDuration, restoreSequence, type SequenceClip } from "../services/export/sequence";
import { StudioIcon } from "./studio-icon";
import { EditTimeline } from "./edit-timeline";
import { ChromaKeyPanel } from "./chroma-key-panel";
import { mediaKey, shellKeyValueStore } from "../services/video/media-index";
import { createStillExportEngine } from "../services/export/still-export";
import { formatClock } from "../core/video/timecode";
import { createPlayerTracker, type TrackerSession } from "../services/segmentation/player-tracker";
import { createTrackStore, createTrackedForeground } from "../services/segmentation/track-store";
import { TrackingOverlay, TrackingPanel, type TrackMode } from "./tracking";
import { FrameRatePanel, PeriodPanel, Transport, useVideoState, usePlayerShortcuts, Viewer } from "./player";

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
  const shellRef = useRef<HTMLDivElement | null>(null);
  const sizeRef = useRef({ width: 0, height: 0 });
  const [engine, setEngine] = useState<VideoEngine | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [processor, setProcessor] = useState<MediaProcessorStatus | null>(null);
  const [freezeMs, setFreezeMs] = useState(1000);
  const [fullscreen, setFullscreen] = useState(false);
  const [panel, setPanel] = useState<"inspector" | "effects" | "settings" | "export">("inspector");
  const [chroma, setChroma] = useState(DEFAULT_CHROMA_KEY);
  const [exportStart, setExportStart] = useState(0);
  const [exportEnd, setExportEnd] = useState(15);
  const [exportQuality, setExportQuality] = useState<ExportQuality>("1080p");
  const [sequence, setSequence] = useState<SequenceClip[]>([]);
  const [exporting, setExporting] = useState(false);
  const captureActive = useRef(false);
  const [exportProgress, setExportProgress] = useState(0);
  const [exportMessage, setExportMessage] = useState<string | null>(null);
  const recent = useSyncExternalStore(runtime.mediaIndex.subscribe, () => runtime.mediaIndex.list());

  useEffect(() => {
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

  const video = useVideoState(engine?.store ?? PLACEHOLDER.store);
  const file = video.file;

  // Annotation editor: its document lives in a store outside React.
  const editor = useMemo(() => createEditorStore(), []);
  const [tool, setTool] = useState<ToolId>("select");
  const [drawStyle, setDrawStyle] = useState<AnnotationStyle>(DEFAULT_STYLE);
  const [box, setBox] = useState({ width: 0, height: 0 });
  const stageRef = useRef<Konva.Stage | null>(null);
  const textRef = useRef<HTMLInputElement | null>(null);
  const kv = useMemo(() => shellKeyValueStore(runtime.shell), [runtime]);
  const [sequenceReady, setSequenceReady] = useState(false);
  useEffect(() => {
    let cancelled = false;
    if (!runtime.native) { setSequenceReady(true); return; }
    void kv.read(`sequences/${session.userId}.json`).then(raw => {
      if (cancelled) return;
      if (raw) { try { setSequence(restoreSequence(raw)); } catch { setError("Saved sequence could not be read; select the clips again."); } }
      setSequenceReady(true);
    }).catch(() => { if (!cancelled) { setError("Saved sequence could not be loaded."); setSequenceReady(true); } });
    return () => { cancelled = true; };
  }, [kv, runtime.native, session.userId]);
  useEffect(() => {
    if (runtime.native && sequenceReady) void kv.write(`sequences/${session.userId}.json`, JSON.stringify(sequence)).catch(() => setError("The sequence could not be saved on this computer."));
  }, [sequence, sequenceReady, runtime.native, kv, session.userId]);
  const clipKey = file && video.status === "ready" ? mediaKey(file) : null;

  useEffect(() => {
    if (!clipKey) {
      editor.load(emptyScene("none"));
      return;
    }
    let stop: (() => void) | null = null;
    let cancelled = false;
    void loadScene(kv, clipKey, runtime.logger).then((scene) => {
      if (cancelled) return;
      editor.load(scene);
      stop = autosaveScene(editor, kv, runtime.logger);
    });
    return () => {
      cancelled = true;
      stop?.();
    };
  }, [clipKey, editor, kv, runtime]);

  useEditorShortcuts(editor, setTool);
  const onSize = useCallback((size: { width: number; height: number }) => setBox(size), []);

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
    const probed = processor?.available ? await runtime.mediaProcessor.probe(picked) : null;
    if (probed?.ok && probed.value.frameRate > 0) engine.setFrameRate(probed.value.frameRate, "probed");
    const key = mediaKey(picked);
    const known = runtime.mediaIndex.get(key);
    if (known) {
      if (known.frameRateSource !== "assumed") engine.setFrameRate(known.frameRate, known.frameRateSource);
      for (const [id, t] of Object.entries(known.periodMarks)) engine.setPeriodMark(id as never, t);
      if (known.lastPositionSeconds > 0) await engine.seek(known.lastPositionSeconds);
    }
    const state = engine.store.get();
    setExportStart(0);
    setExportEnd(Math.min(15, state.durationSeconds));
    setExportMessage(null);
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
    if (captureActive.current) return;
    const picked = await runtime.shell.pickVideoFile();
    if (!picked.ok) return setError(picked.error.userMessage);
    if (picked.value && !captureActive.current) await openMedia(picked.value);
  };

  const reopen = async (path: string) => {
    if (captureActive.current) return;
    const picked = await runtime.shell.openPath(path);
    if (!picked.ok) return setError(picked.error.userMessage);
    if (!captureActive.current) await openMedia(picked.value);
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

  usePlayerShortcuts(exporting ? null : engine, freezeMs, () => void toggleFullscreen());

  const getOverlay = useCallback((size: { width: number; height: number }) => {
    if (engine && captureActive.current) flushSync(() => engine.store.set({ currentTime: videoRef.current?.currentTime ?? engine.currentTime() }));
    const stage = stageRef.current;
    if (!stage || stage.width() === 0) return null;
    const ui = stage.findOne(".ui");
    ui?.hide();
    const canvas = stage.toCanvas({ pixelRatio: size.width / stage.width() });
    ui?.show();
    return canvas;
  }, [engine, exporting]);

  const captureVideo = useCallback((request: ExportVideoRequest) => {
    const element = videoRef.current;
    if (!engine || !element) {
      return Promise.resolve(fail<ExportedArtifact>(new StudioError("export", "No open video", "Open a video before exporting.")));
    }
    return captureAnnotatedVideo(engine, element, getOverlay, request, setExportProgress);
  }, [engine, getOverlay]);

  const exporter = useMemo(
    () => createStillExportEngine(() => engine?.frameSource() ?? null, getOverlay, captureVideo),
    [engine, getOverlay, captureVideo],
  );

  const exportStill = async () => {
    if (!engine) return;
    const size = { width: engine.store.get().width, height: engine.store.get().height };
    const clock = engine.frameClock();
    const result = await exporter.exportStill({ timeSeconds: clock.timeSeconds, size });
    if (!result.ok) return setError(result.error.userMessage);
    const saved = await runtime.shell.writeBinary(`exports/frame-${clock.frame}.png`, result.value.bytes ?? new Uint8Array());
    if (!saved.ok) setError(saved.error.userMessage);
    else runtime.logger.info("Exported still", { path: saved.value, frame: clock.frame });
  };

  const addToSequence = () => {
    if (!file) return;
    try {
      setSequence(addSequenceClip(sequence, { id: crypto.randomUUID(), file, start: exportStart, end: exportEnd, duration: video.durationSeconds }));
    } catch (cause) { setError(String(cause)); }
  };

  const exportVideo = async () => {
    if (!engine || !file || exporting) return;
    const rangeError = exportRangeError(exportStart, exportEnd, video.durationSeconds);
    if (!sequence.length && rangeError) return setError(rangeError);
    if (!processor?.available) return setError(processor?.reason ?? "The bundled video processor is unavailable.");
    captureActive.current = true;
    setExporting(true);
    setExportProgress(0);
    setExportMessage(null);
    setError(null);
    try {
      const entries = sequence.length ? sequence : [{ id: "current", file, start: exportStart, end: exportEnd, duration: video.durationSeconds }];
      const cachePaths: string[] = [];
      const original = engine.store.get();
      try {
        for (const [index, entry] of entries.entries()) {
          if (engine.store.get().file?.path !== entry.file.path) {
            await openMedia(entry.file);
            if (engine.store.get().status !== "ready") throw new Error("A sequence source could not be opened.");
            editor.load(await loadScene(kv, mediaKey(entry.file), runtime.logger));
            await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
          }
          const result = await exporter.exportVideo({ timeSeconds: entry.start, startTime: entry.start, endTime: entry.end, size: exportDimensions(exportQuality), quality: exportQuality });
          if (!result.ok) throw result.error;
          const extension = result.value.mimeType.startsWith("video/mp4") ? "mp4" : "webm";
          const cachePath = `exports/annotated-${Date.now()}-${index}.${extension}`;
          const written = await runtime.shell.writeBinary(cachePath, result.value.bytes ?? new Uint8Array());
          if (!written.ok) throw written.error;
          cachePaths.push(cachePath);
          setExportProgress((index + 1) / entries.length * 0.9);
        }
      } finally {
        if (original.file && engine.store.get().file?.path !== original.file.path) await openMedia(original.file);
        await engine.seek(original.currentTime);
      }
      setExportProgress(0.92);
      const converted = await runtime.mediaProcessor.convertSequenceToMp4(cachePaths, `TeamCore-${exportQuality}-60fps.mp4`, entries.map(e => ({path:e.file.path,start:e.start,end:e.end})));
      if (!converted.ok) return setError(converted.error.userMessage);
      setExportMessage(converted.value ? `MP4 saved: ${converted.value}` : "Save cancelled; no MP4 was created.");
      setExportProgress(1);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Video export failed.");
    } finally {
      captureActive.current = false;
      setExporting(false);
    }
  };

  const capabilities = runtime.shell.capabilities();

  // Phase 4: SAM 2 tracked players become the real foreground layer.
  const tracker = useMemo(() => createPlayerTracker(runtime.config.segmentationServiceUrl, runtime.logger), [runtime]);
  const tracks = useMemo(() => createTrackStore(), []);
  const [trackMode, setTrackMode] = useState<TrackMode>("off");
  const [trackSel, setTrackSel] = useState<string | null>(null);
  const [trackSession, setTrackSession] = useState<TrackerSession | null>(null);
  const trackVersion = useSyncExternalStore(tracks.subscribe, tracks.version);
  const chromaRef = useRef(chroma);
  chromaRef.current = chroma;
  const chromaForeground = useMemo(
    () => createChromaKeyForeground(() => engine?.frameSource() ?? null, () => chromaRef.current),
    [engine],
  );
  const foreground = useMemo(
    () => trackSession
      ? createTrackedForeground(tracks, () => engine?.frameSource() ?? null)
      : chroma.enabled
        ? chromaForeground
        : runtime.foreground,
    // version: repaint when masks change
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [trackSession, tracks, engine, runtime, trackVersion, chroma, chromaForeground],
  );

  return (
    <div className={`shell ${fullscreen ? "theater" : ""}`} ref={shellRef}>
      <header className="topbar">
        <div className="brand">TEAMCORE <span>STUDIO</span><small>VIDEO TELESTRATION</small></div>
        <span className="header-divider" />
        <button type="button" onClick={() => void openFile()} disabled={!engine || exporting}>
          <StudioIcon name="import" size={16} /> Import video
        </button>
        <span className="local-pill"><span className="dot on" /> LOCAL WORKSPACE</span>
        <span className="spacer" />
        <button className="primary export-top" disabled={!file || exporting} onClick={() => setPanel("export")}><StudioIcon name="export" size={16} /> {exporting ? "Exporting…" : "Export"}</button>
        <span className="account-label" style={{ fontSize: 11, color: "var(--muted)" }}>{session.email ?? session.userId}</span>
        <button type="button" onClick={onSignOut} disabled={exporting}>
          Sign out
        </button>
      </header>

      <div className="body">
        <aside className="media-sidebar">
          <div className="panel-heading"><StudioIcon name="film" /><span>Media library</span><span className="muted">{recent.length}</span></div>
          <button className="import-tile" disabled={!engine || exporting} onClick={() => void openFile()}><StudioIcon name="import" size={24} /><strong>Import match footage</strong><span>Browse files on this computer</span></button>
          {engine && <ClipCard engine={engine} />}
          <div className="card">
            <div className="label">Local sources</div>
            {recent.length === 0 ? (
              <p className="hint">Videos you open are remembered here with their halves and last position.</p>
            ) : (
              recent.slice(0, 8).map((entry) => (
                <div className="recent" key={entry.key}>
                  <button
                    type="button"
                    disabled={exporting || !runtime.shell.canReopenByPath()}
                    onClick={() => void reopen(entry.path)}
                    title={runtime.shell.canReopenByPath() ? entry.path : "Pick the file again in the browser preview"}
                  >
                    <span className="media-thumb"><StudioIcon name="film" size={22} /></span><span className="media-name">{entry.name}</span>
                  </button>
                  <span className="muted">
                    {formatClock(entry.lastPositionSeconds)} / {formatClock(entry.durationSeconds)}
                  </span>
                </div>
              ))
            )}
          </div>

          <div className="local-note"><span className="dot on" /><div><strong>Your footage stays yours.</strong><p>Videos and projects stay on this computer. Nothing is uploaded.</p></div></div>
        </aside>

        <aside className="inspector-sidebar">
          <div className="panel-tabs" role="tablist" aria-label="Workspace panels">{(["inspector", "effects", "settings", "export"] as const).map(tab => <button key={tab} role="tab" aria-selected={panel === tab} className={panel === tab ? "active" : ""} onClick={() => setPanel(tab)}>{tab === "inspector" ? "Graphics" : tab[0].toUpperCase() + tab.slice(1)}</button>)}</div>
          <div className="panel-content" role="tabpanel" aria-label={panel} inert={exporting && panel !== "export"}>
          {panel === "inspector" && engine && <><div className="panel-heading"><StudioIcon name="settings" /><span>Graphic inspector</span></div><PropertiesPanel store={editor} engine={engine} style={drawStyle} onStyle={setDrawStyle} textRef={textRef} /><LayersPanel store={editor} engine={engine} /></>}
          {panel === "effects" && <><div className="panel-heading"><StudioIcon name="spotlight" /><span>Pitch compositing</span></div><ChromaKeyPanel settings={chroma} onChange={setChroma} disabled={!file || exporting} /><details className="advanced"><summary>Advanced player isolation</summary>          {engine && (
            <TrackingPanel
              tracker={tracker}
              store={tracks}
              engine={engine}
              path={runtime.native && file ? file.path : null}
              mode={trackMode}
              onMode={setTrackMode}
              selected={trackSel}
              onSelect={setTrackSel}
              session={trackSession}
              onSession={setTrackSession}
            />
          )}

</details></>}
          {panel === "settings" && engine && <><div className="panel-heading"><StudioIcon name="settings" /><span>Source settings</span></div><PeriodPanel engine={engine} /><FrameRatePanel engine={engine} /><p className="hint">These settings describe the source footage. Export remains 16:9 at 60 fps.</p></>}
          {panel === "export" && <>
          <div className="card">
            <div className="label">Export MP4 · 16:9 · 60 fps</div>
            <label className="field">Start (seconds)<input type="number" min="0" max={video.durationSeconds} value={exportStart} disabled={exporting} onChange={(e) => setExportStart(Number(e.target.value))} /></label>
            <label className="field">End (seconds)<input type="number" min="0" max={video.durationSeconds} value={exportEnd} disabled={exporting} onChange={(e) => setExportEnd(Number(e.target.value))} /></label>
            <div className="row"><button disabled={!file || exporting} onClick={() => setExportStart(video.currentTime)}>Set start here</button><button disabled={!file || exporting} onClick={() => setExportEnd(video.currentTime)}>Set end here</button></div>
            <label className="field">Quality<select value={exportQuality} disabled={exporting} onChange={(e) => setExportQuality(e.target.value as ExportQuality)}><option value="1080p">Full HD 1920 × 1080</option><option value="720p">HD 1280 × 720</option></select></label>
            <button type="button" disabled={!file || exporting} onClick={addToSequence}>Add range to sequence</button>
            {sequence.length > 0 && <p className="hint">Exporting {sequence.length} clips · {formatClock(sequenceDuration(sequence))}. Arrange clips in the timeline.</p>}
            <p className="hint">Frame-by-frame rendering; audio comes from the original trimmed sources. Keep the window visible. Lower-rate sources retain their original motion detail.</p>
            {exporting && <progress aria-label="Export progress" max="1" value={exportProgress} />}
            {exportMessage && <p className="hint" role="status">{exportMessage}</p>}
            <div className="row">
              <button type="button" onClick={() => void exportStill()} disabled={!file || exporting}>
                Export still
              </button>
              <button type="button" onClick={() => void exportVideo()} disabled={!file || exporting || !processor?.available} title={processor?.reason ?? "Export local MP4"}>
                {exporting ? "Exporting…" : "Export video"}
              </button>
            </div>
          </div>

          </>}
          {error && <p className="notice error" role="alert">{error}</p>}
          {engine && <EngineError engine={engine} />}
          </div>
        </aside>

        <main className={`stage ${exporting ? "exporting" : ""}`}>
          <div className="viewer-heading"><div><span className="section-title">PREVIEW MONITOR</span><span className="viewer-filename">{file?.name ?? "Untitled session"}</span></div><span className="viewer-spec">{file ? `${video.width} × ${video.height} · ${video.frameRate.toFixed(2)} fps` : "Local video · Original quality"}</span></div>
          <div className={`tool-dock ${!file ? "tools-inactive" : ""}`} inert={!file || exporting}><ToolBar tool={tool} onTool={t => { setTool(t); setPanel("inspector"); }} store={editor} /></div>
          <Viewer
            engine={engine ?? PLACEHOLDER}
            videoRef={videoRef}
            onSize={onSize}
            overlay={
              engine && file && box.width > 0 ? (
                <EditorStage
                  store={editor}
                  engine={engine}
                  width={box.width}
                  height={box.height}
                  tool={tool}
                  onToolChange={setTool}
                  style={drawStyle}
                  foreground={foreground}
                  stageRef={stageRef}
                  onEditText={() => textRef.current?.focus()}
                />
              ) : null
            }
            tracking={
              engine && file && box.width > 0 && trackSession ? (
                <TrackingOverlay
                  tracker={tracker}
                  store={tracks}
                  engine={engine}
                  session={trackSession}
                  mode={trackMode}
                  selected={trackSel}
                  onSelect={setTrackSel}
                  onError={setError}
                  width={box.width}
                  height={box.height}
                />
              ) : null
            }
          >
            {!file && (
              <div className="empty">
                <StudioIcon name="film" size={44} />
                <span className="section-title">YOUR NEXT TACTICAL STORY</span>
                <h1>A clearer view of the game.</h1>
                <div>Import match footage. Draw the detail. Share the insight.</div>
                <button className="primary" disabled={!engine} onClick={() => void openFile()}><StudioIcon name="import" size={16} /> Import local video</button>
                <div className="muted">Large files stream from disk — nothing is copied into memory.</div>
              </div>
            )}
          </Viewer>
          {engine && (
            <div className="controls">
              <EditTimeline engine={engine} editor={editor} start={exportStart} end={exportEnd} onStart={setExportStart} onEnd={setExportEnd} clips={sequence} onClips={setSequence} onAdd={addToSequence} disabled={exporting} />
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
        <span>Videos and projects: this computer only</span>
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
import type Konva from "konva";
import type { AnnotationStyle } from "../core/contracts/telestration-engine";
import { createEditorStore, emptyScene } from "../editor/document";
import { EditorStage } from "../editor/editor-stage";
import { LayersPanel, PropertiesPanel, ToolBar, useEditorShortcuts } from "../editor/editor-panels";
import { autosaveScene, loadScene } from "../editor/scene-persistence";
import { DEFAULT_STYLE, type ToolId } from "../editor/tools";
