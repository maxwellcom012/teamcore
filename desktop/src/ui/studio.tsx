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
import { sequenceDuration, restoreSequence, type SequenceClip } from "../services/export/sequence";
import { addClip, addFolder, EMPTY_LIBRARY, exportJobs, joinPath, moveSelectedClip, patchClip, removeClip, removeFolder, restoreLibrary, selectClips, selectedClips, type ClipLibrary, type ExportJob, type ExportMode, type LibraryClip } from "../services/export/clip-library";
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
  const [library, setLibrary] = useState<ClipLibrary>(EMPTY_LIBRARY);
  const [saveFolder, setSaveFolder] = useState<string>(EMPTY_LIBRARY.folders[0]!.id);
  const [exportMode, setExportMode] = useState<ExportMode>("merged");
  const [closedFolders, setClosedFolders] = useState<readonly string[]>([]);
  const [activeClip, setActiveClip] = useState<string | null>(null);
  const [newFolder, setNewFolder] = useState("");
  const ticked = useMemo(() => selectedClips(library), [library]);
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
  const [libraryReady, setLibraryReady] = useState(false);
  useEffect(() => {
    let cancelled = false;
    if (!runtime.native) { setLibraryReady(true); return; }
    void (async () => {
      try {
        const raw = await kv.read(`library/${session.userId}.json`);
        if (cancelled) return;
        if (raw) setLibrary(restoreLibrary(raw));
        else {
          // Clips saved by the earlier single-sequence version move into the first folder.
          const old = await kv.read(`sequences/${session.userId}.json`);
          if (cancelled || !old) return;
          setLibrary(restoreSequence(old).reduce((lib, clip) => addClip(lib, { ...clip, folderId: lib.folders[0]!.id }), EMPTY_LIBRARY));
        }
      } catch {
        if (!cancelled) setError("Saved clips could not be read on this computer.");
      } finally {
        if (!cancelled) setLibraryReady(true);
      }
    })();
    return () => { cancelled = true; };
  }, [kv, runtime.native, session.userId]);
  useEffect(() => {
    if (runtime.native && libraryReady) void kv.write(`library/${session.userId}.json`, JSON.stringify(library)).catch(() => setError("Your clips could not be saved on this computer."));
  }, [library, libraryReady, runtime.native, kv, session.userId]);
  useEffect(() => {
    if (!library.folders.some((f) => f.id === saveFolder)) setSaveFolder(library.folders[0]?.id ?? "");
  }, [library.folders, saveFolder]);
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

  const message = (cause: unknown, fallback: string) => (cause instanceof Error ? cause.message : fallback);

  const saveClip = () => {
    if (!file) return;
    try {
      setLibrary(addClip(library, { id: crypto.randomUUID(), file, start: exportStart, end: exportEnd, duration: video.durationSeconds, folderId: saveFolder }));
      setClosedFolders((closed) => closed.filter((id) => id !== saveFolder));
      setError(null);
    } catch (cause) { setError(message(cause, "The clip could not be saved.")); }
  };

  /** Opens a saved clip for drawing: its source, its range, parked on its first frame. */
  const openClip = async (clip: LibraryClip) => {
    if (!engine || captureActive.current) return;
    if (engine.store.get().file?.path !== clip.file.path) {
      await openMedia(clip.file);
      if (engine.store.get().status !== "ready") return;
    }
    await engine.seek(clip.start);
    setExportStart(clip.start);
    setExportEnd(clip.end);
    setActiveClip(clip.id);
  };

  const createFolder = () => {
    try {
      const id = crypto.randomUUID();
      setLibrary(addFolder(library, id, newFolder));
      setSaveFolder(id);
      setNewFolder("");
      setError(null);
    } catch (cause) { setError(message(cause, "The folder could not be added.")); }
  };

  // [ and ] mark the clip start and end at the playhead.
  useEffect(() => {
    if (!engine) return;
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (captureActive.current || (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.tagName === "SELECT"))) return;
      if (event.key === "[") setExportStart(engine.currentTime());
      if (event.key === "]") setExportEnd(engine.currentTime());
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [engine]);

  const exportVideo = async () => {
    if (!engine || !file || exporting) return;
    const jobs: ExportJob[] = ticked.length
      ? exportJobs(library, exportMode, exportQuality)
      : [{ fileName: `TeamCore-${exportQuality}-60fps.mp4`, clips: [{ id: "current", file, start: exportStart, end: exportEnd, duration: video.durationSeconds }] }];
    const rangeError = exportRangeError(exportStart, exportEnd, video.durationSeconds);
    if (!ticked.length && rangeError) return setError(rangeError);
    if (!processor?.available) return setError(processor?.reason ?? "The bundled video processor is unavailable.");
    // Ask where to save before any rendering starts.
    const separate = ticked.length > 0 && exportMode === "separate";
    const destination = separate ? await runtime.mediaProcessor.pickExportFolder() : await runtime.mediaProcessor.pickExportFile(jobs[0]!.fileName);
    if (!destination.ok) return setError(destination.error.userMessage);
    if (!destination.value) return setExportMessage("Export cancelled; nothing was created.");
    const target = destination.value;
    captureActive.current = true;
    setExporting(true);
    setExportProgress(0);
    setExportMessage(null);
    setError(null);
    try {
      const entries: SequenceClip[] = jobs.flatMap((job) => [...job.clips]);
      const rendered = new Map<string, string>();
      const original = engine.store.get();
      try {
        for (const [index, entry] of entries.entries()) {
          setExportMessage(`Rendering clip ${index + 1} of ${entries.length}…`);
          if (engine.store.get().file?.path !== entry.file.path) {
            await openMedia(entry.file);
            if (engine.store.get().status !== "ready") throw new Error("A clip source could not be opened. Check that the video is still in the same place.");
            editor.load(await loadScene(kv, mediaKey(entry.file), runtime.logger));
            await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
          }
          const result = await exporter.exportVideo({ timeSeconds: entry.start, startTime: entry.start, endTime: entry.end, size: exportDimensions(exportQuality), quality: exportQuality });
          if (!result.ok) throw result.error;
          const extension = result.value.mimeType.startsWith("video/mp4") ? "mp4" : "webm";
          const cachePath = `exports/annotated-${Date.now()}-${index}.${extension}`;
          const written = await runtime.shell.writeBinary(cachePath, result.value.bytes ?? new Uint8Array());
          if (!written.ok) throw written.error;
          rendered.set(entry.id, cachePath);
          setExportProgress((index + 1) / entries.length * 0.9);
        }
      } finally {
        if (original.file && engine.store.get().file?.path !== original.file.path) await openMedia(original.file);
        await engine.seek(original.currentTime);
      }
      for (const [index, job] of jobs.entries()) {
        setExportMessage(separate ? `Saving file ${index + 1} of ${jobs.length}…` : "Joining the clips…");
        const converted = await runtime.mediaProcessor.convertSequenceToMp4(
          job.clips.map((c) => rendered.get(c.id)!),
          job.fileName,
          job.clips.map((c) => ({ path: c.file.path, start: c.start, end: c.end })),
          separate ? joinPath(target, job.fileName) : target,
        );
        if (!converted.ok) throw new Error(converted.error.userMessage);
        setExportProgress(0.9 + (index + 1) / jobs.length * 0.1);
      }
      setExportMessage(separate ? `${jobs.length} clips saved in ${target}` : `Video saved: ${target}`);
      setExportProgress(1);
    } catch (cause) {
      setExportMessage(null);
      setError(cause instanceof Error ? cause.message : cause instanceof StudioError ? cause.userMessage : "Video export failed.");
    } finally {
      captureActive.current = false;
      setExporting(false);
    }
  };

  // Development-only handle so the browser check can render a real export and inspect it.
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    (window as unknown as { __studioCheck?: unknown }).__studioCheck = { exporter, engine, editor };
  }, [exporter, engine, editor]);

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
          <section className="clip-library" aria-label="Clip folders">
            <div className="panel-heading"><StudioIcon name="layers" /><span>Clip folders</span><span className="muted">{ticked.length}/{library.clips.length} ticked</span></div>
            <div className="row library-actions">
              <button type="button" disabled={exporting || !library.clips.length} onClick={() => setLibrary(selectClips(library, true))}>Select all</button>
              <button type="button" disabled={exporting || !ticked.length} onClick={() => setLibrary(selectClips(library, false))}>Clear</button>
            </div>
            {library.folders.map((folder) => {
              const clips = library.clips.filter((c) => c.folderId === folder.id);
              const open = !closedFolders.includes(folder.id);
              return (
                <div className="folder" key={folder.id}>
                  <div className="folder-head">
                    <input type="checkbox" aria-label={`Select folder ${folder.name}`} checked={clips.length > 0 && clips.every((c) => c.selected)} disabled={exporting || !clips.length} onChange={(e) => setLibrary(selectClips(library, e.target.checked, folder.id))} />
                    <button type="button" className="folder-name" aria-expanded={open} onClick={() => setClosedFolders(open ? [...closedFolders, folder.id] : closedFolders.filter((id) => id !== folder.id))}>
                      <span className="chevron">{open ? "▾" : "▸"}</span>{folder.name}
                    </button>
                    <span className="muted">{clips.length}</span>
                    {!clips.length && library.folders.length > 1 && <button type="button" className="ghost" aria-label={`Delete folder ${folder.name}`} disabled={exporting} onClick={() => setLibrary(removeFolder(library, folder.id))}>×</button>}
                  </div>
                  {open && clips.map((clip) => (
                    <div className={`clip-row ${activeClip === clip.id ? "active" : ""}`} key={clip.id}>
                      <input type="checkbox" aria-label={`Select ${clip.name}`} checked={clip.selected} disabled={exporting} onChange={(e) => setLibrary(patchClip(library, clip.id, { selected: e.target.checked }))} />
                      <button type="button" className="clip-open" disabled={exporting} title="Open this clip to draw on it" onClick={() => void openClip(clip)}>
                        <strong>{clip.name}</strong>
                        <small>{formatClock(clip.start)} → {formatClock(clip.end)}</small>
                      </button>
                      <button type="button" className="ghost" aria-label={`Remove ${clip.name}`} disabled={exporting} onClick={() => setLibrary(removeClip(library, clip.id))}>×</button>
                    </div>
                  ))}
                  {open && !clips.length && <p className="folder-empty">No clips yet</p>}
                </div>
              );
            })}
            <form className="new-folder" onSubmit={(e) => { e.preventDefault(); createFolder(); }}>
              <input aria-label="New folder name" placeholder="New folder…" value={newFolder} disabled={exporting} onChange={(e) => setNewFolder(e.target.value)} />
              <button type="submit" disabled={exporting || !newFolder.trim()}>Add</button>
            </form>
          </section>

          <div className="card">
            <div className="label">Match videos</div>
            {recent.length === 0 ? (
              <p className="hint">Videos you open are remembered here.</p>
            ) : (
              recent.slice(0, 6).map((entry) => (
                <button
                  key={entry.key}
                  type="button"
                  className={`source-row ${file?.path === entry.path ? "active" : ""}`}
                  disabled={exporting || !runtime.shell.canReopenByPath()}
                  onClick={() => void reopen(entry.path)}
                  title={runtime.shell.canReopenByPath() ? entry.path : "Pick the file again in the browser preview"}
                >
                  <StudioIcon name="film" size={15} /><span className="media-name">{entry.name}</span><span className="muted">{formatClock(entry.durationSeconds)}</span>
                </button>
              ))
            )}
          </div>

          <div className="local-note"><span className="dot on" /><div><strong>Your footage stays yours.</strong><p>Videos and projects stay on this computer. Nothing is uploaded.</p></div></div>
        </aside>

        <aside className="inspector-sidebar">
          <div className="panel-tabs" role="tablist" aria-label="Workspace panels">{(["inspector", "effects", "settings", "export"] as const).map(tab => <button key={tab} role="tab" aria-selected={panel === tab} className={panel === tab ? "active" : ""} onClick={() => setPanel(tab)}>{tab === "inspector" ? "Graphics" : tab[0].toUpperCase() + tab.slice(1)}</button>)}</div>
          <div className="panel-content" role="tabpanel" aria-label={panel} inert={exporting && panel !== "export"}>
          {panel === "inspector" && engine && <><div className="panel-heading"><StudioIcon name="settings" /><span>Graphic inspector</span></div><PropertiesPanel store={editor} engine={engine} style={drawStyle} onStyle={setDrawStyle} textRef={textRef} /><LayersPanel store={editor} engine={engine} /></>}
          {panel === "effects" && <><div className="panel-heading"><StudioIcon name="spotlight" /><span>Pitch compositing</span></div><ChromaKeyPanel settings={chroma} onChange={setChroma} disabled={!file || exporting} getFrame={() => engine?.frameSource() ?? null} /><details className="advanced"><summary>Advanced player isolation</summary>          {engine && (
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
            <p className="export-summary" role="status">
              {ticked.length
                ? <><strong>{ticked.length} {ticked.length === 1 ? "clip" : "clips"}</strong> ticked · {formatClock(sequenceDuration(ticked))}</>
                : <>No clips ticked. The current IN → OUT range ({formatClock(exportStart)} → {formatClock(exportEnd)}) will be exported.</>}
            </p>
            <div className="mode-choice" role="radiogroup" aria-label="Export as">
              <label className={exportMode === "merged" ? "active" : ""}><input type="radio" name="export-mode" checked={exportMode === "merged"} disabled={exporting || !ticked.length} onChange={() => setExportMode("merged")} /><span><strong>One video</strong><small>All ticked clips joined in order</small></span></label>
              <label className={exportMode === "separate" ? "active" : ""}><input type="radio" name="export-mode" checked={exportMode === "separate"} disabled={exporting || !ticked.length} onChange={() => setExportMode("separate")} /><span><strong>Separate files</strong><small>One MP4 per clip, named by folder</small></span></label>
            </div>
            <label className="field">Quality<select value={exportQuality} disabled={exporting} onChange={(e) => setExportQuality(e.target.value as ExportQuality)}><option value="1080p">Full HD 1920 × 1080</option><option value="720p">HD 1280 × 720</option></select></label>
            <p className="hint">Drawings are rendered into every clip and the original sound is kept. Keep this window visible while it renders.</p>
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
              <EditTimeline engine={engine} editor={editor} start={exportStart} end={exportEnd} onStart={setExportStart} onEnd={setExportEnd} clips={ticked} folders={library.folders} folderId={saveFolder} onFolder={setSaveFolder} onSave={saveClip} onMove={(id, direction) => setLibrary(moveSelectedClip(library, id, direction))} onUntick={(id) => setLibrary(patchClip(library, id, { selected: false }))} onOpen={(clip) => void openClip(clip)} disabled={exporting} />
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
