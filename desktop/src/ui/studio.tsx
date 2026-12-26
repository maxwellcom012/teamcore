import { ContextMenu, type MenuTarget, type MenuAction } from "./context-menu";
import { DEFAULT_LAYOUT, ResizeHandle, useWorkspace, WorkspaceControls } from "./workspace";
import { sceneFile } from "../editor/scene-persistence";
import { duplicate, remove, reorder, update } from "../editor/document";
import type { CSSProperties } from "react";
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
import { createChromaKeyForeground, DEFAULT_CHROMA_KEY, modelFor } from "../services/video/chroma-key";
import { edgeRamp, haldClut, HALD_SIDE, samplePitch, type FramePixels } from "../services/video/pitch-model";
import { encoderCandidates } from "../services/export/native-export";
import { ExportCancelled, runExport } from "../services/export/export-runner";
import { renderAnnotationsFrames, renderAnnotationsPng } from "../editor/offscreen-render";
import { addButton, buttonForKey, defaultBoard, finishTag, restoreBoard, startTag, type ActiveTag, type TagBoard, type TagButton } from "../services/tagging/board";
import { TaggingBoard } from "./tagging-board";
import { sequenceDuration, restoreSequence, type SequenceClip } from "../services/export/sequence";
import { addSlide, patchSlide, placeClip, splitClip, addClip, addFolder, EMPTY_LIBRARY, exportJobs, joinPath, moveSelectedClip, patchClip, removeClip, removeFolder, renameFolder, restoreLibrary, retimeClip, selectClips, selectedClips, type ClipLibrary, type ExportJob, type ExportMode, type LibraryClip } from "../services/export/clip-library";
import { StudioIcon } from "./studio-icon";
import { createHoldStore, useHold, usePausePlayback } from "../editor/hold";
import { addPause, DEFAULT_PAUSE_SECONDS, pausesOf } from "../editor/timing";
import { renderCaptionPng, renderSlidePng } from "../services/export/slide-art";
import { EditTimeline } from "./edit-timeline";
import { ChromaKeyPanel, framePixels, readPitch } from "./chroma-key-panel";
import { mediaKey, shellKeyValueStore } from "../services/video/media-index";
import { createStillExportEngine } from "../services/export/still-export";
import { formatClock } from "../core/video/timecode";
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
  const [context, setContext] = useState<MenuTarget | null>(null);
  const closeContext = useCallback(() => setContext(null), []);
  const sources = useRef(new Map<string, LocalMediaFile>());
  const [importing, setImporting] = useState(false);
  const [saveStatus, setSaveStatus] = useState("");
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
  const [exportFps, setExportFps] = useState<"60" | "source">("60");
  const [exportCaptions, setExportCaptions] = useState(false);
  const [library, setLibrary] = useState<ClipLibrary>(EMPTY_LIBRARY);
  const [saveFolder, setSaveFolder] = useState<string>(EMPTY_LIBRARY.folders[0]!.id);
  const [exportMode, setExportMode] = useState<ExportMode>("merged");
  const [closedFolders, setClosedFolders] = useState<readonly string[]>([]);
  const [activeClip, setActiveClip] = useState<string | null>(null);
  const [newFolder, setNewFolder] = useState("");
  const ticked = useMemo(() => selectedClips(library), [library]);
  const [exporting, setExporting] = useState(false);
  const captureActive = useRef(false);
  const cancelExport = useRef(false);
  const [board, setBoard] = useState<TagBoard>(() => defaultBoard(EMPTY_LIBRARY.folders));
  const [boardReady, setBoardReady] = useState(false);
  const [activeTags, setActiveTags] = useState<readonly ActiveTag[]>([]);
  const boardRef = useRef(board);
  boardRef.current = board;
  const activeTagsRef = useRef(activeTags);
  activeTagsRef.current = activeTags;
  const activeClipRef = useRef(activeClip);
  activeClipRef.current = activeClip;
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
  const [pitchMode, setPitchMode] = useState<PitchMode>("off");
  const [pitchSetup, setPitchSetup] = useState<PitchSetup>(DEFAULT_PITCH_SETUP);
  const [pitchGrid, setPitchGrid] = useState(false);
  const openPitch = () => { setPanel("settings"); setLayout((current) => ({ ...current, inspector: true, focus: false })); };
  const [box, setBox] = useState({ width: 0, height: 0 });
  const stageRef = useRef<Konva.Stage | null>(null);
  const textRef = useRef<HTMLInputElement | null>(null);
  const kv = useMemo(() => shellKeyValueStore(runtime.shell), [runtime]);
  const { layout, setLayout } = useWorkspace(kv, session.userId, setError);
  const [libraryReady, setLibraryReady] = useState(false);
  useEffect(() => {
    let cancelled = false;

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
    if (libraryReady) void kv.write(`library/${session.userId}.json`, JSON.stringify(library)).catch(() => setError("Your clips could not be saved on this computer."));
  }, [library, libraryReady, runtime.native, kv, session.userId]);
  useEffect(() => {
    if (!library.folders.some((f) => f.id === saveFolder)) setSaveFolder(library.folders[0]?.id ?? "");
  }, [library.folders, saveFolder]);
  const clipKey = file && video.status === "ready" ? mediaKey(file) : null;

  // Tagging board layout: read once the folders are known, saved shortly after every change.
  useEffect(() => {
    if (!libraryReady) return;
    let cancelled = false;
    void kv.read(`tagging/${session.userId}.json`).catch(() => null).then((raw) => {
      if (cancelled) return;
      setBoard(restoreBoard(raw, library.folders));
      setBoardReady(true);
    });
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kv, libraryReady, session.userId]);
  useEffect(() => {
    if (!boardReady) return;
    void kv.write(`tagging/${session.userId}.json`, JSON.stringify(board)).catch(() => setError("Your tagging board could not be saved on this computer."));
  }, [board, boardReady, kv, session.userId]);

  // An event belongs to one video: opening another video drops unfinished recordings.
  useEffect(() => setActiveTags([]), [file?.path]);

  /** Ends the given recordings and saves each as a clip in its button's folder. */
  const finishTags = useCallback((tags: readonly ActiveTag[], discard = false) => {
    if (!engine || !tags.length) return;
    const state = engine.store.get();
    const time = engine.currentTime();
    setActiveTags((current) => current.filter((t) => !tags.includes(t)));
    const source = state.file;
    if (discard || !source) return;
    setLibrary((lib) => {
      let next = lib;
      for (const tag of tags) {
        const button = boardRef.current.buttons.find((b) => b.id === tag.buttonId);
        const range = button ? finishTag(tag, button, time, state.durationSeconds) : null;
        if (!button || !range) continue;
        try {
          if (!next.folders.some((f) => f.id === button.folderId)) next = addFolder(next, button.folderId, button.label);
          next = addClip(next, { id: crypto.randomUUID(), file: source, ...range, duration: state.durationSeconds, folderId: button.folderId });
        } catch { /* an invalid range is simply not saved */ }
      }
      return next;
    });
  }, [engine]);

  useEffect(() => {
    if (!engine) return;
    return engine.store.subscribe((state) => {
      if (activeTagsRef.current.length && state.durationSeconds > 0 && state.currentTime >= state.durationSeconds - 0.02) finishTags(activeTagsRef.current);
    });
  }, [engine, finishTags]);

  /** First press starts recording the event at the playhead; the second press ends it. */
  const pressTag = useCallback((button: TagButton) => {
    if (!engine || captureActive.current || engine.store.get().status !== "ready") return;
    (document.activeElement as HTMLElement | null)?.blur();
    const running = activeTagsRef.current.find((t) => t.buttonId === button.id);
    if (running) return finishTags([running]);
    setActiveTags((current) => [...current, startTag(button, engine.currentTime())]);
    if (!engine.store.get().playing) void engine.play();
  }, [engine, finishTags]);

  // Space ends the running events, Esc discards them, a button's key presses it.
  useEffect(() => {
    if (!engine) return;
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (captureActive.current || event.ctrlKey || event.metaKey || event.altKey) return;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.tagName === "SELECT" || target.isContentEditable)) return;
      const tags = activeTagsRef.current;
      if (tags.length && (event.key === " " || event.key === "Escape")) {
        event.preventDefault();
        event.stopImmediatePropagation();
        finishTags(tags, event.key === "Escape");
        return;
      }
      const button = buttonForKey(boardRef.current, event.key);
      if (button && engine.store.get().status === "ready") {
        event.preventDefault();
        event.stopImmediatePropagation();
        pressTag(button);
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [engine, finishTags, pressTag]);

  const addTagButton = () => {
    const id = crypto.randomUUID();
    let n = library.folders.length + 1;
    while (library.folders.some((f) => f.name.toLowerCase() === `event ${n}`)) n += 1;
    setLibrary(addFolder(library, id, `Event ${n}`));
    setBoard(addButton(board, { id: `tag-${id}`, label: `Event ${n}`, folderId: id }));
  };

  /** A renamed button renames its folder while the two still share a name. */
  const updateBoard = useCallback((next: TagBoard) => {
    const previous = boardRef.current;
    setBoard(next);
    for (const button of next.buttons) {
      const before = previous.buttons.find((b) => b.id === button.id);
      if (!before || before.label === button.label || !button.label.trim()) continue;
      setLibrary((lib) => {
        const folder = lib.folders.find((f) => f.id === button.folderId);
        if (!folder || folder.name !== before.label) return lib;
        try { return renameFolder(lib, folder.id, button.label); } catch { return lib; }
      });
    }
  }, []);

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
      stop = autosaveScene(editor, kv, { ...runtime.logger, warn: (text, detail) => { runtime.logger.warn(text, detail); setError("Your drawings could not be saved locally. Keep the program open and use Save workspace."); } });
    });
    return () => {
      cancelled = true;
      stop?.();
    };
  }, [clipKey, editor, kv, runtime]);

  useEditorShortcuts(editor, setTool);
  // Pause blocks: the picture stops on a frame while its graphics play.
  const hold = useMemo(createHoldStore, []);
  const pausesRun = useCallback(() => !captureActive.current, []);
  usePausePlayback(engine, editor, hold, pausesRun);
  const holding = useHold(hold);
  const addPauseHere = () => {
    if (!engine || engine.store.get().status !== "ready") return;
    engine.pause();
    const frame = engine.store.get().frame;
    if (pausesOf(editor.get().scene).some((p) => p.frame === frame)) return setError("This frame already has a pause. Change its length in the Graphics panel.");
    editor.apply(addPause({ id: crypto.randomUUID(), frame, seconds: DEFAULT_PAUSE_SECONDS }));
    setError(null);
  };
  const onSize = useCallback((size: { width: number; height: number }) => { sizeRef.current = size; setBox(size); }, []);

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
    setPitchMode("off"); setPitchGrid(false);
    if (!engine) return;
    setError(null);
    if (activeTagsRef.current.length) finishTags(activeTagsRef.current);
    engine.pause();
    const scene = editor.get().scene;
    if (scene.clipKey !== "none") {
      try { await kv.write(sceneFile(scene.clipKey), JSON.stringify(scene)); }
      catch { setError("Your drawings could not be saved. Video switching was stopped."); return; }
    }
    sources.current.set(picked.path, picked);
    setActiveClip(null);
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
    if (captureActive.current || importing) return;
    setImporting(true);
    try {
      if (runtime.shell.pickVideoFiles) {
        const picked = await runtime.shell.pickVideoFiles();
        if (!picked.ok) return setError(picked.error.userMessage);
        for (const source of picked.value) { if (captureActive.current) break; await openMedia(source); }
      } else {
        const picked = await runtime.shell.pickVideoFile();
        if (!picked.ok) return setError(picked.error.userMessage);
        if (picked.value) await openMedia(picked.value);
      }
    } finally { setImporting(false); }
  };
  const reopen = async (path: string) => {
    if (captureActive.current || importing) return;
    const local = sources.current.get(path);
    if (local && !runtime.native) return openMedia(local);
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
    // A title slide has no footage: it is edited in the Export panel.
    if (clip.slide) { setActiveClip(clip.id); setPanel("export"); setLayout((current) => ({ ...current, inspector: true, focus: false })); return; }
    if (engine.store.get().file?.path !== clip.file.path) {
      const described = runtime.native ? await runtime.shell.openPath(clip.file.path) : null;
      if (described && !described.ok) return setError(described.error.userMessage);
      await openMedia(described?.ok ? described.value : sources.current.get(clip.file.path) ?? clip.file);
      if (engine.store.get().status !== "ready" || engine.store.get().file?.path !== clip.file.path) return;
    }
    await engine.seek(clip.start);
    setExportStart(clip.start);
    setExportEnd(clip.end);
    setActiveClip(clip.id);
  };

  /** A block dragged on the coding timeline: the clip keeps its folder and name, only its times change. */
  const retimeFromTimeline = (id: string, range: { start: number; end: number }) => {
    try {
      setLibrary(retimeClip(library, id, range));
      if (id === activeClip) { setExportStart(range.start); setExportEnd(range.end); }
      setError(null);
    } catch (cause) { setError(message(cause, "The clip could not be retimed.")); }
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
      if (event.key !== "[" && event.key !== "]") return;
      const time = engine.currentTime();
      if (event.key === "[") setExportStart(time);
      else setExportEnd(time);
      // With a saved clip open, the same keys move that clip's start and end.
      const clipId = activeClipRef.current;
      if (!clipId) return;
      setLibrary((lib) => {
        const clip = lib.clips.find((c) => c.id === clipId);
        if (!clip || clip.file.path !== engine.store.get().file?.path) return lib;
        try { return retimeClip(lib, clipId, event.key === "[" ? { start: time } : { end: time }); } catch { return lib; }
      });
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [engine]);

  const exportVideo = async () => {
    if (!engine || !file || exporting) return;
    const jobs: ExportJob[] = ticked.length
      ? exportJobs(library, exportMode, exportQuality)
      : [{ fileName: `TeamCore-${exportQuality}.mp4`, clips: [{ id: "current", file, start: exportStart, end: exportEnd, duration: video.durationSeconds }] }];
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
    cancelExport.current = false;
    setExporting(true);
    setExportProgress(0);
    setExportMessage(null);
    setError(null);
    try {
      const cache = await runtime.shell.cacheDirectory();
      if (!cache.ok) throw new Error(cache.error.userMessage);
      const workDir = `exports/run-${crypto.randomUUID()}`;
      const workPath = (name: string) => joinPath(joinPath(cache.value, workDir), name);
      const writeWorkFile = async (name: string, bytes: Uint8Array) => {
        const written = await runtime.shell.writeBinary(`${workDir}/${name}`, bytes);
        if (!written.ok) throw new Error(written.error.userMessage);
        return workPath(name);
      };
      await writeWorkFile("export.txt", new TextEncoder().encode(new Date().toISOString()));
      const settings = chromaRef.current;
      const openPath = file.path;
      const outcome = await runExport(
        jobs,
        { frame: exportDimensions(exportQuality), ...(exportFps === "60" ? { frameRate: 60 } : {}), outputFor: (job) => (separate ? joinPath(target, job.fileName) : target), encoders: encoderCandidates(navigator.userAgent), captions: exportCaptions },
        {
          runTool: async (tool, args, onLine) => {
            const result = await runtime.mediaProcessor.runTool(tool, args, onLine);
            if (!result.ok) throw new Error(result.error.userMessage);
            return result.value;
          },
          writeWorkFile,
          workPath,
          sceneFor: async (source, info) => {
            if (source.path === openPath) return { scene: editor.get().scene, frameRate: engine.store.get().frameRate };
            const described = await runtime.shell.openPath(source.path);
            const key = mediaKey(described.ok ? described.value : source);
            return { scene: await loadScene(kv, key, runtime.logger), frameRate: runtime.mediaIndex.get(key)?.frameRate ?? (info.frameRate || 30) };
          },
          renderOverlay: (annotations, picture, clock, calibrations, pass) => {
            // Drawings keep the thickness they have in the preview monitor.
            const width = sizeRef.current.width || 1280;
            return renderAnnotationsPng(annotations, { width, height: (width * picture.height) / picture.width }, picture, clock, calibrations, pass);
          },
          renderSlide: renderSlidePng,
          renderCaption: renderCaptionPng,
          renderMotion: (annotations,picture,clocks,receive,calibrations,pass) => { const width = sizeRef.current.width || 1280; return renderAnnotationsFrames(annotations, { width, height: width*picture.height/picture.width }, picture, clocks, receive, calibrations, pass); },
          pitchTable: async (source, times) => {
            if (!settings.enabled) return null;
            // Each clip reads its own pitch, so light and camera changes between clips do not matter.
            const frames: FramePixels[] = [];
            for (const time of times) {
              const jpeg = await runtime.mediaProcessor.extractFrame(source, Math.round(time * 1000), 1000);
              if (!jpeg.ok) continue;
              const bitmap = await createImageBitmap(new Blob([jpeg.value as BlobPart], { type: "image/jpeg" }));
              const pixels = framePixels(bitmap);
              bitmap.close();
              if (pixels) frames.push(pixels);
            }
            const model = modelFor({ pitch: samplePitch(frames) ?? settings.pitch, sensitivity: settings.sensitivity });
            return { bytes: haldClut(model), side: HALD_SIDE, cleanup: Math.round(settings.cleanup), tighten: Math.round(settings.tighten), despill: settings.despill, ramp: edgeRamp(settings.softness) };
          },
          onProgress: (fraction, text) => { setExportProgress(fraction); setExportMessage(text); },
          cancelled: () => cancelExport.current,
        },
      );
      const took = outcome.seconds < 90 ? `${Math.max(1, Math.round(outcome.seconds))} seconds` : `${(outcome.seconds / 60).toFixed(1)} minutes`;
      setExportMessage(`${separate ? `${jobs.length} clips saved in ${target}` : `Video saved: ${target}`} · rendered in ${took} on this computer (${outcome.encoder.label}).`);
      setExportProgress(1);
    } catch (cause) {
      setExportMessage(cause instanceof ExportCancelled ? "Export cancelled." : null);
      if (!(cause instanceof ExportCancelled)) setError(cause instanceof StudioError ? cause.userMessage : cause instanceof Error ? cause.message : "Video export failed.");
    } finally {
      captureActive.current = false;
      setExporting(false);
    }
  };

  const stopExport = () => {
    cancelExport.current = true;
    void runtime.mediaProcessor.stopTools();
  };

  // Development-only handle so the browser check can render a real export and inspect it.
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    (window as unknown as { __studioCheck?: unknown }).__studioCheck = { exporter, engine, editor };
  }, [exporter, engine, editor]);

  const capabilities = runtime.shell.capabilities();

  const chromaRef = useRef(chroma);
  chromaRef.current = chroma;
  const chromaForeground = useMemo(
    () => createChromaKeyForeground(() => engine?.frameSource() ?? null, () => chromaRef.current),
    [engine],
  );
  // With isolation on, every newly opened video gets its own pitch read once it shows a frame.
  useEffect(() => {
    if (!clipKey || !engine || !chromaRef.current.enabled) return;
    const timer = setTimeout(() => {
      const pitch = readPitch(engine.frameSource());
      if (pitch) setChroma((current) => ({ ...current, pitch }));
    }, 600);
    return () => clearTimeout(timer);
  }, [clipKey, engine]);
  const foreground = chroma.enabled ? chromaForeground : runtime.foreground;

  const workspaceSnapshot = useRef({ path: file?.path, activeClip, exportStart, exportEnd, chroma, drawStyle });
  workspaceSnapshot.current = { path: file?.path, activeClip, exportStart, exportEnd, chroma, drawStyle };
  const saveWorkspace = async () => {
    try {
      editor.end();
      const scene = editor.get().scene;
      if (scene.clipKey !== "none") await kv.write(sceneFile(scene.clipKey), JSON.stringify(scene));
      await kv.write(`library/${session.userId}.json`, JSON.stringify(library));
      await kv.write(`tagging/${session.userId}.json`, JSON.stringify(boardRef.current));
      await kv.write(`workspace/session-${session.userId}.json`, JSON.stringify(workspaceSnapshot.current));
      await runtime.mediaIndex.flush();
      setSaveStatus("Workspace saved locally");
      return true;
    } catch { setError("Your workspace could not be saved. Keep the program open and try Save workspace again."); return false; }
  };
  const saveRef = useRef(saveWorkspace); saveRef.current = saveWorkspace;
  useEffect(() => {
    if (file && video.status === "ready") void kv.write(`workspace/session-${session.userId}.json`, JSON.stringify(workspaceSnapshot.current)).catch(() => setError("The open session could not be saved."));
  }, [file, activeClip, exportStart, exportEnd, chroma, drawStyle, video.status, kv, session.userId]);
  const restored = useRef(false);
  useEffect(() => {
    if (!engine || !libraryReady || restored.current) return;
    restored.current = true;
    if (!runtime.native) return;
    void kv.read(`workspace/session-${session.userId}.json`).then(async raw => {
      if (!raw || engine.store.get().file) return;
      const saved = JSON.parse(raw);
      if (typeof saved.path !== "string") return;
      const source = await runtime.shell.openPath(saved.path);
      if (!source.ok) { setError("The previous source video is unavailable. Import it again; your saved tags and drawings remain."); return; }
      await openMedia(source.value);
      if (engine.store.get().file?.path !== saved.path) return;
      if (Number.isFinite(saved.exportStart)) setExportStart(saved.exportStart);
      if (Number.isFinite(saved.exportEnd)) setExportEnd(saved.exportEnd);
      if (library.clips.some(c => c.id === saved.activeClip)) setActiveClip(saved.activeClip);
      if (saved.drawStyle && typeof saved.drawStyle.stroke === "string") setDrawStyle({ ...DEFAULT_STYLE, ...saved.drawStyle });
      if (saved.chroma && typeof saved.chroma.enabled === "boolean") setChroma({ ...DEFAULT_CHROMA_KEY, ...saved.chroma });
    }).catch(() => setError("The previous session could not be restored. Your saved clip library is still available."));
  }, [engine, libraryReady, runtime.native, kv, session.userId]);
  useEffect(() => {
    if (!runtime.native) return;
    let cancelled = false; let unlisten: (() => void) | undefined; let closing = false;
    void import("@tauri-apps/api/window").then(async ({ getCurrentWindow }) => {
      const window = getCurrentWindow();
      const stop = await window.onCloseRequested(async e => {
        e.preventDefault();
        if (closing) return;
        if (captureActive.current) { setError("Finish or cancel the export before closing the program."); return; }
        if (activeTagsRef.current.length) { setError("End the recording with Space before closing so your event is saved."); return; }
        closing = true;
        if (await saveRef.current()) await window.destroy();
        closing = false;
      });
      if (cancelled) stop(); else unlisten = stop;
    }).catch(() => setError("Close protection could not be enabled; use Save workspace before closing."));
    return () => { cancelled = true; unlisten?.(); };
  }, [runtime.native]);
  const menuActions: MenuAction[] = [];
  const action = (label: string, run: () => void, disabled = false, danger = false) => menuActions.push({ label, run, disabled: exporting || disabled, danger });
  const selectedGraphic = context?.id ? editor.get().scene.annotations.find(a => a.id === context.id) : null;
  const contextClip = context?.id ? library.clips.find(c => c.id === context.id) : null;
  if (context?.region === "graphic" && selectedGraphic) {
    const ids = [selectedGraphic.id];
    action("Edit graphic", () => { editor.select(ids); setPanel("inspector"); setLayout({ ...layout, inspector: true, focus: false }); });
    for (const color of PALETTE.slice(0, 6)) action(`Color ${color}`, () => editor.apply(update(ids, a => ({ ...a, style: { ...a.style, stroke: color } }))), selectedGraphic.locked);
    action("Behind players", () => editor.apply(update(ids, a => ({ ...a, layer: "ground" }))));
    action("Above players", () => editor.apply(update(ids, a => ({ ...a, layer: "above" }))));
    action("Bring to front", () => editor.apply(reorder(ids, "front")));
    action("Duplicate graphic", () => { const copied = duplicate(ids); editor.apply(copied.change); editor.select(copied.newIds); });
    action(selectedGraphic.locked ? "Unlock graphic" : "Lock graphic", () => editor.apply(update(ids, a => ({ ...a, locked: !a.locked }))));
    action("Delete graphic", () => editor.apply(remove(ids)), selectedGraphic.locked, true);
  } else if (context?.region === "clip" && contextClip) {
    action("Open clip", () => void openClip(contextClip));
    const time = engine?.currentTime() ?? 0;
    const canSplit = file?.path === contextClip.file.path && time - contextClip.start >= 0.5 && contextClip.end - time >= 0.5;
    action("Split clip at playhead", () => { try { setLibrary(splitClip(library, contextClip.id, time, crypto.randomUUID())); } catch (e) { setError(message(e, "The clip could not be split.")); } }, !canSplit);
    for (const folder of library.folders.filter(f => f.id !== contextClip.folderId)) action(`Move to ${folder.name}`, () => setLibrary(patchClip(library, contextClip.id, { folderId: folder.id })));
    action(contextClip.selected ? "Remove from export" : "Include in export", () => setLibrary(patchClip(library, contextClip.id, { selected: !contextClip.selected })));
    action("Export only this clip", () => { setLibrary(patchClip(selectClips(library, false), contextClip.id, { selected: true })); setPanel("export"); setLayout({ ...layout, inspector: true, focus: false }); });
    action("Delete tagged clip", () => setLibrary(removeClip(library, contextClip.id)), false, true);
  } else if (context?.region === "video") {
    action(video.playing ? "Pause video" : "Play video", () => void engine?.togglePlay(), !file);
    action("Add a pause on this frame", addPauseHere, !file);
    action("Reset video zoom", () => engine?.setZoom({ scale: 1, x: 0, y: 0 }), !file);
    action("Save full-resolution snapshot", () => void exportStill(), !file);
    action("Align pitch outline", () => { openPitch(); engine?.pause(); setError(null); setPitchMode("mark"); }, !file);
    action("Draw 3D Spotlight (O)", () => { setTool("spotlight"); setLayout({ ...layout, tools: true, focus: false }); }, !file);
    action(layout.focus ? "Restore panels" : "Focus video", () => setLayout({ ...layout, focus: !layout.focus }));
    action("Import more videos", () => void openFile());
  } else if (context?.region === "timeline") {
    action("Mark clip start here", () => setExportStart(engine?.currentTime() ?? 0), !file);
    action("Mark clip end here", () => setExportEnd(engine?.currentTime() ?? 0), !file);
    action("Save IN to OUT as clip", saveClip, !file);
    action("Show export settings", () => { setPanel("export"); setLayout({ ...layout, inspector: true, focus: false }); });
    action("Hide coding timeline", () => setLayout({ ...layout, timeline: false }));
  } else {
    if (context?.region === "media") action("Import more videos", () => void openFile());
    for (const key of ["media", "inspector", "timeline", "tools", "tagging"] as const) action(`${layout[key] ? "Hide" : "Show"} ${key === "tagging" ? "tagging board" : key}`, () => setLayout({ ...layout, [key]: !layout[key], focus: false }));
    action("Reset workspace", () => setLayout({ ...DEFAULT_LAYOUT }));
    action("Save workspace locally", () => void saveWorkspace());
  }

  const panelShown = (tab: typeof panel) => panel === tab && layout.inspector && !layout.focus;
  const togglePanel = (tab: typeof panel) => { const hide = panelShown(tab); setPanel(tab); setLayout({ ...layout, inspector: !hide, focus: false }); };
  const railButton = (icon: Parameters<typeof StudioIcon>[0]["name"], text: string, label: string, active: boolean, run: () => void, disabled = false) => (
    <button type="button" className={`rail-button ${active ? "active" : ""}`} aria-label={label} aria-pressed={active} title={label} disabled={disabled} onClick={run}><StudioIcon name={icon} size={20} /><span>{text}</span></button>
  );
  const activeSlide = library.clips.find((c) => c.id === activeClip && c.slide);

  return (
    <div className={`shell ${fullscreen ? "theater" : ""} ${layout.focus ? "viewer-focus" : ""}`} ref={shellRef}
      style={{ "--media-width": `${layout.media && !layout.focus ? layout.mediaWidth : 0}px`, "--inspector-width": `${layout.inspector && !layout.focus ? layout.inspectorWidth : 0}px`, "--media-split": layout.media && !layout.focus ? "5px" : "0px", "--inspector-split": layout.inspector && !layout.focus ? "5px" : "0px", "--timeline-height": `${layout.timelineHeight}px` } as CSSProperties}
      onContextMenu={e => {
        e.preventDefault();
        const target = (e.target as HTMLElement).closest<HTMLElement>("[data-context]");
        const region = target?.dataset.context as MenuTarget["region"] | undefined;
        setContext({ region: region ?? "panels", ...(target?.dataset.clip ? { id: target.dataset.clip } : {}), x: e.clientX, y: e.clientY });
      }}>
      <nav className="rail" aria-label="Studio sections">
        <div className="tc-mark" role="img" aria-label="TeamCore Studio">TC</div>
        {railButton("film", "Media", "Media library", layout.media && !layout.focus, () => setLayout({ ...layout, media: !layout.media || layout.focus, focus: false }))}
        {railButton("board", "Tagging", "Tagging board", layout.tagging && !layout.focus, () => setLayout({ ...layout, tagging: !layout.tagging || layout.focus, focus: false }))}
        <span className="rail-sep" />
        {railButton("pen", "Graphics", "Graphics panel", panelShown("inspector"), () => togglePanel("inspector"))}
        {railButton("sparkle", "Effects", "Effects panel", panelShown("effects"), () => togglePanel("effects"))}
        {railButton("pitch", "Pitch", "Pitch panel", panelShown("settings"), () => togglePanel("settings"))}
        {railButton("export", "Export", "Export panel", panelShown("export"), () => togglePanel("export"))}
        <span className="spacer" />
        {railButton("save", "Save", "Save workspace", false, () => void saveWorkspace(), exporting)}
        {railButton("logout", "Sign out", "Sign out", false, () => { if (activeTagsRef.current.length) return setError("End the recording with Space before signing out."); void saveWorkspace().then(saved => { if (saved) onSignOut(); }); }, exporting)}
      </nav>
      <header className="topbar">
        <div className="brand"><strong>TeamCore Studio</strong><small>Video analysis &amp; telestration</small></div>
        <span className="header-divider" />
        <button type="button" onClick={() => void openFile()} disabled={!engine || exporting || importing}>
          <StudioIcon name="import" size={16} /> {importing ? "Importing…" : "Import videos"}
        </button>
        <WorkspaceControls layout={layout} onLayout={setLayout} />
        <button type="button" aria-pressed={layout.focus} onClick={() => setLayout({ ...layout, focus: !layout.focus })}><StudioIcon name="focus" size={16} /> {layout.focus ? "Restore panels" : "Focus video"}</button>
        <span className="spacer" />
        <span className="local-pill"><span className="dot on" /> ON THIS COMPUTER</span>
        <button className="primary export-top" disabled={!file || exporting} onClick={() => { setPanel("export"); setLayout({ ...layout, inspector: true, focus: false }); }}><StudioIcon name="export" size={16} /> {exporting ? "Exporting…" : "Export"}</button>
        <span className="avatar" title={session.email ?? session.userId} aria-label={`Signed in as ${session.email ?? session.userId}`}>{(session.email ?? "U").slice(0, 1).toUpperCase()}</span>
      </header>

      <div className="body">
        <aside className="media-sidebar" data-context="media" style={{ display: layout.media && !layout.focus ? undefined : "none" }}>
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
                    <div data-context="clip" data-clip={clip.id} className={`clip-row ${activeClip === clip.id ? "active" : ""}`} key={clip.id}>
                      <input type="checkbox" aria-label={`Select ${clip.name}`} checked={clip.selected} disabled={exporting} onChange={(e) => setLibrary(patchClip(library, clip.id, { selected: e.target.checked }))} />
                      <button type="button" className="clip-open" aria-label={`Edit ${clip.name}`} disabled={exporting} title="Open this clip to draw on it" onClick={() => void openClip(clip)}>
                        <strong>{clip.name}</strong>
                        <small>{clip.slide ? `Title slide · ${(clip.end - clip.start).toFixed(1)}s` : `${formatClock(clip.start)} → ${formatClock(clip.end)}`}</small>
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
              recent.map((entry) => (
                <button
                  key={entry.key}
                  type="button"
                  className={`source-row ${file?.path === entry.path ? "active" : ""}`}
                  disabled={exporting || (!runtime.shell.canReopenByPath() && !sources.current.has(entry.path))}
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

        {layout.media && !layout.focus && <ResizeHandle label="Resize media library" value={layout.mediaWidth} min={170} max={480} onChange={mediaWidth => setLayout({ ...layout, mediaWidth })} />}
        <aside className="inspector-sidebar" data-context="panels" style={{ display: layout.inspector && !layout.focus ? undefined : "none" }}>
          <div className="panel-tabs" role="tablist" aria-label="Workspace panels">{(["inspector", "effects", "settings", "export"] as const).map(tab => <button key={tab} role="tab" aria-selected={panel === tab} className={panel === tab ? "active" : ""} onClick={() => setPanel(tab)}>{tab === "inspector" ? "Graphics" : tab[0].toUpperCase() + tab.slice(1)}</button>)}</div>
          <div className="panel-content" role="tabpanel" aria-label={panel} inert={exporting && panel !== "export"}>
          {panel === "inspector" && engine && <><div className="panel-heading"><StudioIcon name="settings" /><span>Graphic inspector</span></div><PropertiesPanel store={editor} engine={engine} style={drawStyle} onStyle={setDrawStyle} textRef={textRef} tool={tool} /><PausePanel store={editor} engine={engine} /><LayersPanel store={editor} engine={engine} /></>}
          {panel === "effects" && <><div className="panel-heading"><StudioIcon name="spotlight" /><span>Pitch compositing</span></div><ChromaKeyPanel settings={chroma} onChange={setChroma} disabled={!file || exporting} getFrame={() => engine?.frameSource() ?? null} /></>}
          {panel === "settings" && engine && <><div className="panel-heading"><StudioIcon name="settings" /><span>Pitch &amp; source</span></div><PitchPanel store={editor} engine={engine} setup={pitchSetup} onSetup={setPitchSetup} mode={pitchMode} onMode={mode => { setError(null); setPitchMode(mode); }} grid={pitchGrid} onGrid={setPitchGrid} disabled={!file || exporting} /><label className="field">Manual camera tilt · {drawStyle.cameraTilt ?? 32}°<input aria-label="Manual camera tilt" type="range" min={15} max={90} value={drawStyle.cameraTilt ?? 32} onChange={e => {
            const cameraTilt = Number(e.target.value); setDrawStyle(current => ({ ...current, cameraTilt }));
            editor.apply(update(editor.get().scene.annotations.filter(a => a.layer !== "screen").map(a => a.id), a => ({ ...a, style: { ...a.style, cameraTilt } })));
          }} /></label><p className="hint">15° = low broadcast camera; 90° = overhead. Used only for graphics drawn where the pitch has not been read; a pitch reading replaces it.</p><details className="graphic-controls"><summary>Source timing</summary><PeriodPanel engine={engine} /><FrameRatePanel engine={engine} /></details><p className="hint">These settings describe the source footage. Export settings are chosen separately in the Export panel.</p></>}
          {panel === "export" && <>
          <div className="card">
            <div className="label">Export MP4 · 16:9 · rendered on this computer</div>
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
            <label className="field">Frame rate<select aria-label="Export frame rate" value={exportFps} disabled={exporting} onChange={(e) => setExportFps(e.target.value as "60" | "source")}><option value="60">60 fps</option><option value="source">Source frame rate (faster)</option></select></label>
            <label className="check-row"><input type="checkbox" aria-label="Show clip names" checked={exportCaptions} disabled={exporting} onChange={(e) => setExportCaptions(e.target.checked)} /><span><strong>Show clip names</strong><small>Each clip opens with its name for 3 seconds</small></span></label>
            <p className="hint">Each clip is cut, drawn on and encoded by this computer in one pass, using the graphics card when it has a video encoder. Original sound is kept. Source frame rate avoids making duplicate frames.</p>
            {exporting && <progress aria-label="Export progress" max="1" value={exportProgress} />}
            {exportMessage && <p className="hint" role="status">{exportMessage}</p>}
            <div className="row">
              <button type="button" onClick={() => void exportStill()} disabled={!file || exporting}>
                Export still
              </button>
              <button type="button" className="primary" onClick={() => void exportVideo()} disabled={!file || exporting || !processor?.available} title={processor?.reason ?? "Export local MP4"}>
                {exporting ? "Exporting…" : "Export video"}
              </button>
              {exporting && <button type="button" onClick={stopExport}>Cancel</button>}
            </div>
          </div>
          <div className="card slide-card">
            <div className="label">Title slides</div>
            <p className="hint">A title card between clips. It is saved in the chosen folder and exported in its place in the order below the timeline.</p>
            {activeSlide?.slide && <div className="slide-editor">
              <div className="slide-preview" aria-hidden="true"><b>TC</b><strong>{activeSlide.slide.title || "Title"}</strong><span>{activeSlide.slide.subtitle}</span></div>
              <label className="field">Title<input aria-label="Slide title" value={activeSlide.slide.title} disabled={exporting} onChange={(e) => setLibrary(patchSlide(library, activeSlide.id, { title: e.target.value }))} /></label>
              <label className="field">Second line<input aria-label="Slide second line" value={activeSlide.slide.subtitle} disabled={exporting} onChange={(e) => setLibrary(patchSlide(library, activeSlide.id, { subtitle: e.target.value }))} /></label>
              <label className="field">Shown for {(activeSlide.end - activeSlide.start).toFixed(1)}s<input aria-label="Slide length" type="range" min={1} max={10} step={0.5} value={activeSlide.end - activeSlide.start} disabled={exporting} onChange={(e) => setLibrary(patchSlide(library, activeSlide.id, { seconds: Number(e.target.value) }))} /></label>
            </div>}
            <button type="button" className="wide-action" disabled={exporting || !library.folders.length} onClick={() => { const id = crypto.randomUUID(); try { setLibrary(addSlide(library, { id, folderId: saveFolder || library.folders[0]!.id, title: "Title" })); setActiveClip(id); setError(null); } catch (cause) { setError(message(cause, "The slide could not be added.")); } }}><StudioIcon name="slide" size={16} /> Add a title slide</button>
          </div>

          </>}
          {error && <p className="notice error" role="alert">{error}</p>}
          {engine && <EngineError engine={engine} />}
          </div>
        </aside>

        {layout.inspector && !layout.focus && <div className="right-split"><ResizeHandle label="Resize inspector" value={layout.inspectorWidth} min={220} max={500} reverse onChange={inspectorWidth => setLayout({ ...layout, inspectorWidth })} /></div>}
        <main className={`stage ${exporting ? "exporting" : ""}`}>
          <div className="viewer-heading"><div><span className="section-title">PREVIEW MONITOR</span><span className="viewer-filename">{file?.name ?? "Untitled session"}</span></div>{file && <PitchChip store={editor} frame={video.frame} frameRate={video.frameRate} onOpen={openPitch} />}<span className="viewer-spec">{file ? `${video.width} × ${video.height} · ${video.frameRate.toFixed(2)} fps` : "Local video · Original quality"}</span></div>
          <div style={{ display: layout.tools && !layout.focus ? undefined : "none" }} className={`tool-dock ${!file ? "tools-inactive" : ""}`} inert={!file || exporting}><ToolBar tool={tool} onTool={t => { setTool(t); setPanel("inspector"); }} store={editor} /></div>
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
                  pitchMode={exporting ? "off" : pitchMode}
                  pitchSetup={pitchSetup}
                  showPitchGrid={pitchGrid}
                  onPitchMode={setPitchMode}
                  onPitchError={message => setError(message || null)}
                  hold={hold}
                  onContext={(id, x, y) => setContext({ region: id ? "graphic" : "video", ...(id ? { id } : {}), x, y })}
                />
              ) : null
            }

          >
            {activeTags.map((tag) => {
              const button = board.buttons.find((b) => b.id === tag.buttonId);
              return <div className="badge rec" key={tag.buttonId} role="status"><span className="rec-dot" />REC · {button?.label ?? "Event"} <span className="time">{formatClock(Math.max(0, video.currentTime - tag.start))}</span></div>;
            })}
            {holding?.running && <div className="badge hold" role="status">❚❚ PAUSE · {holding.elapsed.toFixed(1)}s</div>}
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
            <div className="controls" data-context="timeline">
              {layout.timeline && !layout.focus && <ResizeHandle label="Resize coding timeline" value={layout.timelineHeight} min={120} max={650} vertical reverse onChange={timelineHeight => setLayout({ ...layout, timelineHeight })} />}
              <div className="timeline-scroll" style={{ display: layout.timeline && !layout.focus ? undefined : "none" }}>
              <EditTimeline engine={engine} editor={editor} hold={hold} onAddPause={addPauseHere} start={exportStart} end={exportEnd} library={library} board={board} activeTags={activeTags} activeClip={activeClip} ticked={ticked} folderId={saveFolder} onFolder={setSaveFolder} onSave={saveClip} onMove={(id, direction) => setLibrary(moveSelectedClip(library, id, direction))} onUntick={(id) => setLibrary(patchClip(library, id, { selected: false }))} onOpen={(clip) => void openClip(clip)} onRetime={retimeFromTimeline} onPlace={(id, target, after) => setLibrary(placeClip(library, id, target, after))} disabled={exporting} />
              </div>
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

      {file && boardReady && layout.tagging && !layout.focus && (
        <TaggingBoard
          board={board}
          onBoard={updateBoard}
          folders={library.folders}
          active={activeTags}
          now={video.currentTime}
          counts={Object.fromEntries(library.folders.map((f) => [f.id, library.clips.filter((c) => c.folderId === f.id && c.file.path === file.path).length]))}
          disabled={exporting}
          onPress={pressTag}
          onAdd={addTagButton}
        />
      )}

      <ContextMenu target={context} actions={menuActions} onClose={closeContext} />
      <footer className="statusbar"><span role="status">{saveStatus}</span>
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
import { createEditorStore, emptyScene, type EditorStore } from "../editor/document";
import { useEditorState } from "../editor/editor-stage";
import { EditorStage, type PitchMode } from "../editor/editor-stage";
import { PitchPanel } from "./pitch-panel";
import { activeCalibration, DEFAULT_PITCH_SETUP, type PitchSetup } from "../editor/pitch-calibration";
import { LayersPanel, PausePanel, PropertiesPanel, ToolBar, useEditorShortcuts } from "../editor/editor-panels";
import { autosaveScene, loadScene } from "../editor/scene-persistence";
import { DEFAULT_STYLE, PALETTE, type ToolId } from "../editor/tools";

/** Always-visible state of the pitch reading at the current moment; opens the pitch panel. */
function PitchChip({ store, frame, frameRate, onOpen }: { store: EditorStore; frame: number; frameRate: number; onOpen: () => void }) {
  const { scene } = useEditorState(store);
  const read = !!activeCalibration(scene.calibrations, frame, frameRate);
  return <button type="button" className={`pitch-chip ${read ? "on" : ""}`} onClick={onOpen} title="Pitch reading">{read ? "PITCH READ" : "PITCH NOT READ"}</button>;
}
