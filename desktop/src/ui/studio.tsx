import { GraphicInspectorSections, GraphicSelectionObserver, VisualizationsLibrary } from "./visualizations-library";
import { createPerformanceSettings } from "../core/performance/settings";
import { PerformanceDashboard, PerformanceMonitor } from "./performance-panel";
import { ShortcutSheet } from "./shortcut-sheet";
import { comboOf, isTypingTarget } from "../core/shortcuts/registry";
import { matchesMediaFilter, mediaStatus, MEDIA_FILTER_NAMES, type MediaFilter } from "../core/proxy/status";
import { ConfirmDialog, ContextMenu, type Confirmation, type MenuItem, type MenuTarget, type MenuAction } from "./context-menu";
import { DEFAULT_LAYOUT, PANEL_NAMES, PANEL_TABS, PANEL_TAB_NAMES, ResizeHandle, useWorkspace, WorkspaceControls, WorkspaceTabs, WORKSPACE_IDS, WORKSPACE_NAMES, type PanelTab } from "./workspace";
import { useClipDrag } from "./clip-drag";
import { ClipThumb, VideoThumb } from "./clip-thumb";
import { sceneFile } from "../editor/scene-persistence";
import { copyOf, expandGroups, group, ungroup, duplicate, remove, reorder, update } from "../editor/document";
import type { CSSProperties, ReactNode } from "react";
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
import { createChromaKeyForeground, DEFAULT_CHROMA_KEY, modelFor, restorePitchSample } from "../services/video/chroma-key";
import { edgeRamp, haldClut, HALD_SIDE, samplePitch, type FramePixels } from "../services/video/pitch-model";
import { encoderCandidates } from "../services/export/native-export";
import { ExportCancelled, runExport } from "../services/export/export-runner";
import { renderAnnotationsFrames, renderAnnotationsPng } from "../editor/offscreen-render";
import { addButton, buttonForKey, defaultBoard, finishTag, restoreBoard, startTag, type ActiveTag, type TagBoard, type TagButton } from "../services/tagging/board";
import { TaggingBoard } from "./tagging-board";
import { sequenceDuration, restoreSequence, type SequenceClip } from "../services/export/sequence";
import { dropClip, duplicateClip, filterClips, relinkSource, removeSource, renameClip, sourceUse, addSlide, patchSlide, splitClip, addClip, addFolder, EMPTY_LIBRARY, exportJobs, joinPath, moveSelectedClip, patchClip, removeClip, removeFolder, renameFolder, restoreLibrary, retimeClip, selectClips, selectedClips, type ClipLibrary, type ExportJob, type ExportMode, type LibraryClip } from "../services/export/clip-library";
import { StudioIcon } from "./studio-icon";
import { createHoldStore, useHold, usePausePlayback } from "../editor/hold";
import { createMotionPreview, usePreviewGuard } from "../editor/motion-preview";
import { MotionPanel } from "../editor/motion-panel";
import type { LibraryItem } from "../editor/library";
import { hasMotion, type Motion } from "../core/motion/model";
import { EMPTY_PRESETS, restorePresets, serializePresets, type PresetDocument } from "../core/motion/presets";
import { previewLength } from "../editor/motion";
import { pausesOf as scenePauses, presented as presentedGraphic } from "../editor/timing";
import { addPause, DEFAULT_PAUSE_SECONDS, pausesOf } from "../editor/timing";
import { renderCaptionPng, renderSlidePng } from "../services/export/slide-art";
import { EditTimeline } from "./edit-timeline";
import { ChromaKeyPanel, framePixels, readPitch } from "./chroma-key-panel";
import { mediaKey, shellKeyValueStore } from "../services/video/media-index";
import { createStillExportEngine } from "../services/export/still-export";
import { formatClock } from "../core/video/timecode";
import { FrameRatePanel, PeriodPanel, Transport, useVideoState, useVideoSelection, usePlayerShortcuts, Viewer, restoreSound } from "./player";
import { createPictureCleaner } from "../services/video/picture-cleaner";

import { studioVideo, errorVideo, canLoopVideo } from "../core/video/selection";
import { createSettingsStore, APP_DEFAULTS, appSettingsSchema, PROJECT_DEFAULTS, projectSettingsSchema } from "../core/settings/model";
import { SettingsCenter } from "./settings-center";
import { createProxyManager, createProxySettings } from "../core/proxy/model";
import { createNativeProxyTransport } from "../services/video/proxy-native";
import { ProxyLibrary, ProxyPlayback } from "./proxy-controls";
import { createTimelineStore } from "../core/timeline/store";
import { rangeWithBasis } from "../core/timeline/time";
import type { PlaylistPlayback } from "./timeline-playlists";
import { addMarker, markersForSource, playlistClips, playlistFileName, restoreProjectSnapshot, restoreTimeline, serializeProjectSnapshot, type TimelineDocument, type TimelineMarker } from "../core/timeline/model";

export function Studio({
  runtime,
  session,
  onSignOut,
  projectControl,
  onSaveReady,
}: {
  runtime: StudioRuntime;
  session: StudioSession;
  onSignOut: () => void;
  projectControl?: ReactNode;
  onSaveReady?: (handler: (() => Promise<boolean>) | null) => void;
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
  const [chroma, setChroma] = useState(DEFAULT_CHROMA_KEY);
  const [exportStart, setExportStart] = useState(0);
  const [exportEnd, setExportEnd] = useState(15);
  const [exportQuality, setExportQuality] = useState<ExportQuality>("1080p");
  const [exportFps, setExportFps] = useState<"60" | "source">("60");
  const [exportCaptions, setExportCaptions] = useState(false);
  const [timeline] = useState(createTimelineStore);
  const timelineState = useSyncExternalStore(timeline.subscribe, timeline.get, timeline.get);
  const library = timelineState.library;
  const timelineDoc = timelineState.document;
  const lastEdit = useRef<"timeline" | "graphics">("timeline");
  // All clip mutations enter the same real undo/redo document.
  const setLibrary = useCallback((update: ClipLibrary | ((current: ClipLibrary) => ClipLibrary)) => { lastEdit.current = "timeline"; timeline.commitLibrary("Edit clips", update); }, [timeline]);
  const setTimeline = useCallback((update: TimelineDocument | ((current: TimelineDocument) => TimelineDocument), label = "Edit timeline") => { lastEdit.current = "timeline"; timeline.commitDocument(label, update); }, [timeline]);
  const [saveFolder, setSaveFolder] = useState<string>(EMPTY_LIBRARY.folders[0]!.id);
  const [exportMode, setExportMode] = useState<ExportMode>("merged");
  const [closedFolders, setClosedFolders] = useState<readonly string[]>([]);
  const [activeClip, setActiveClip] = useState<string | null>(null);
  const [playlistPlayback, setPlaylistPlayback] = useState<PlaylistPlayback | null>(null);
  const [newFolder, setNewFolder] = useState("");
  const [clipQuery, setClipQuery] = useState("");
  const [sourceFilter, setSourceFilter] = useState<string | null>(null);
  const [renaming, setRenaming] = useState<{ kind: "clip" | "folder"; id: string; value: string } | null>(null);
  const [confirm, setConfirm] = useState<Confirmation | null>(null);
  const [dropping, setDropping] = useState(false);
  /** What is known about each remembered video's file: a playable address, or that it is gone. */
  const [sourceInfo, setSourceInfo] = useState<Record<string, { url?: string; missing?: boolean }>>({});
  const newFolderRef = useRef<HTMLInputElement | null>(null);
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

  // Interlaced recordings: every picture reader below takes the cleaned frame when it is in use.
  const cleaner = useMemo(() => (engine ? createPictureCleaner(engine) : null), [engine]);
  useEffect(() => { if (engine) restoreSound(engine); }, [engine]);
  useEffect(() => () => cleaner?.dispose(), [cleaner]);
  const pictureSource = useCallback(() => cleaner?.source() ?? engine?.frameSource() ?? null, [cleaner, engine]);

  const video = useVideoSelection(engine?.store ?? PLACEHOLDER.store, studioVideo);
  const file = video.file;

  // Annotation editor: its document lives in a store outside React.
  const editor = useMemo(() => createEditorStore(), []);
  const [sceneReady, setSceneReady] = useState(false);
  const sceneFailed = useRef(false);
  useEffect(() => editor.subscribe(() => { lastEdit.current = "graphics"; }), [editor]);
  const [tool, setTool] = useState<ToolId>("select");
  const [drawStyle, setDrawStyle] = useState<AnnotationStyle>(DEFAULT_STYLE);
  const [pitchMode, setPitchMode] = useState<PitchMode>("off");
  const [pitchSetup, setPitchSetup] = useState<PitchSetup>(DEFAULT_PITCH_SETUP);
  const [pitchGrid, setPitchGrid] = useState(false);
  const [pitchDraft, setPitchDraft] = useState<PitchDraftInfo>({ pins: 0, exact: false, ready: false });
  const openPitch = () => showPanel("settings");
  const [box, setBox] = useState({ width: 0, height: 0 });
  const stageRef = useRef<Konva.Stage | null>(null);
  const textRef = useRef<HTMLInputElement | null>(null);
  const kv = useMemo(() => shellKeyValueStore(runtime.shell), [runtime]);
  const { layout, setLayout, active: workspace, switchTo, reset: resetWorkspace } = useWorkspace(kv, session.userId, setError);
  const panel = layout.panel;
  /** Opens the side panel on one tab, in one layout update. */
  const showPanel = useCallback((tab: PanelTab) => setLayout((current) => ({ ...current, panel: tab, inspector: true, focus: false })), [setLayout]);
  const showGraphicProperties = useCallback(() => showPanel("inspector"), [showPanel]);
  const [settingsOpen, setSettingsOpen] = useState<false | string>(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [mediaQuery, setMediaQuery] = useState("");
  const [mediaFilter, setMediaFilter] = useState<MediaFilter>("all");
  const [mediaInfo, setMediaInfo] = useState<string | null>(null);
  const modalOpen = settingsOpen !== false || shortcutsOpen;
  const proxySettings = useMemo(() => createProxySettings(kv, session.userId), [kv, session.userId]);
  const proxies = useMemo(() => createProxyManager(kv, session.userId, proxySettings, runtime.proxyTransport ?? createNativeProxyTransport(), runtime.performance.resources), [kv, session.userId, proxySettings, runtime]);
  const proxyState = useSyncExternalStore(proxies.subscribe, proxies.get, proxies.get);
  useEffect(() => { void proxies.load(); const stop = () => { void proxies.stop(); }; window.addEventListener("beforeunload", stop); return () => { window.removeEventListener("beforeunload", stop); void proxies.stop(); }; }, [proxies]);
  const performanceSettings = useMemo(() => createPerformanceSettings(kv, session.userId), [kv, session.userId]);
  useEffect(() => runtime.performance.configure(performanceSettings), [runtime, performanceSettings]);
  useEffect(() => runtime.performance.start(), [runtime]);
  const performanceBlocked = useRef(false);
  performanceBlocked.current = exporting || importing || activeTags.length > 0;
  useEffect(() => engine ? runtime.performance.attach(engine, proxies, () => performanceBlocked.current) : undefined, [runtime, engine, proxies]);
  useEffect(() => { runtime.performance.setExclusive(exporting); return () => runtime.performance.setExclusive(false); }, [runtime, exporting]);
  const appSettings = useMemo(() => createSettingsStore(kv, `settings/app-${session.userId}.json`, appSettingsSchema, APP_DEFAULTS), [kv, session.userId]);
  const preferences = useSyncExternalStore(appSettings.subscribe, appSettings.get, appSettings.get);
  useEffect(() => { void appSettings.load(); }, [appSettings]);
  useEffect(() => {
    const media = window.matchMedia('(prefers-color-scheme: light)');
    const apply = () => { document.documentElement.dataset.studioTheme = preferences.values.theme === 'system' ? (media.matches ? 'light' : 'dark') : preferences.values.theme; };
    apply(); media.addEventListener('change', apply);
    return () => { media.removeEventListener('change', apply); delete document.documentElement.dataset.studioTheme; };
  }, [preferences.values.theme]);
  useEffect(() => { if (preferences.ready) setFreezeMs(preferences.values.freezeMs); }, [preferences.ready, preferences.values.freezeMs]);
  useEffect(() => { if (engine && preferences.ready && video.status === "ready") engine.setRate(preferences.values.playbackRate); }, [engine, preferences.ready, preferences.values.playbackRate, file, video.status]);
  const projectSettings = useMemo(() => file ? createSettingsStore(kv, sceneFile(mediaKey(file)).replace('scenes/', 'settings/projects/'), projectSettingsSchema, PROJECT_DEFAULTS, mediaKey(file)) : null, [kv, file]);
  useEffect(() => {
    if (!projectSettings) return;
    const apply = () => { const state = projectSettings.get(); if (state.ready && state.hasSaved && state.writable) setDrawStyle(current => ({ ...current, ...state.values })); };
    const stop = projectSettings.subscribe(apply); void projectSettings.load().then(apply); return stop;
  }, [projectSettings]);
  useEffect(() => {
    const element = videoRef.current;
    if (!engine || !element || !preferences.values.loop) return;
    let cancelled = false;
    const repeat = () => { const current = engine.store.get(); if (!canLoopVideo(current, activeClipRef.current, activeTagsRef.current.length, captureActive.current)) return; const source = current.file; void engine.seek(0).then(result => { if (!cancelled && result.ok && engine.store.get().file === source && canLoopVideo(engine.store.get(), activeClipRef.current, activeTagsRef.current.length, captureActive.current)) void engine.play(); }); };
    element.addEventListener('ended', repeat); return () => { cancelled = true; element.removeEventListener('ended', repeat); };
  }, [engine, preferences.values.loop]);
  const [libraryReady, setLibraryReady] = useState(false);
  useEffect(() => {
    let cancelled = false;

    void (async () => {
      try {
        const snapshot = restoreProjectSnapshot(await kv.read(`project/${session.userId}.json`));
        if (cancelled) return;
        if (snapshot) timeline.load(snapshot.library, snapshot.timeline);
        else {
          const raw = await kv.read(`library/${session.userId}.json`);
          if (cancelled) return;
          if (raw) {
            const restored = restoreLibrary(raw);
            timeline.load(restored, restoreTimeline(await kv.read(`timeline/${session.userId}.json`), restored));
          } else {
            // Clips saved by the earlier single-sequence version move into the first folder.
            const old = await kv.read(`sequences/${session.userId}.json`);
            if (cancelled) return;
            const restored = old ? restoreSequence(old).reduce((lib, clip) => addClip(lib, { ...clip, folderId: lib.folders[0]!.id }), EMPTY_LIBRARY) : EMPTY_LIBRARY;
            timeline.load(restored);
          }
        }
      } catch {
        if (!cancelled) setError("Saved clips could not be read on this computer.");
      } finally {
        if (!cancelled) setLibraryReady(true);
      }
    })();
    return () => { cancelled = true; };
  }, [kv, runtime.native, session.userId, timeline]);
  useEffect(() => {
    if (!libraryReady) return;
    const revision = timeline.get().revision;
    void Promise.all([
      // Keep the legacy file for older builds; the snapshot is the recovery source for this build.
      kv.write(`library/${session.userId}.json`, JSON.stringify(library)),
      kv.write(`project/${session.userId}.json`, serializeProjectSnapshot(library, timelineDoc)),
    ]).then(() => timeline.markSaved(revision)).catch(() => setError("Your project could not be saved on this computer."));
  }, [library, timelineDoc, libraryReady, kv, session.userId, timeline]);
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
      if (modalOpen || captureActive.current || event.ctrlKey || event.metaKey || event.altKey) return;
      if (target && isTypingTarget(target)) return;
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
  }, [engine, finishTags, pressTag, modalOpen]);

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
    setSceneReady(false);
    sceneFailed.current = false;
    if (!clipKey) {
      editor.load(emptyScene("none"));
      return;
    }
    let stop: (() => void) | null = null;
    let cancelled = false;
    const source = engine?.store.get().file;
    if (!source) return;
    void loadWorkspaceScene(kv, clipKey, source, session.userId, runtime.logger).then((scene) => {
      if (cancelled) return;
      editor.load(scene);
      setSceneReady(true);
      stop = autosaveScene(editor, kv, { ...runtime.logger, warn: (text, detail) => { runtime.logger.warn(text, detail); setError("Your drawings could not be saved locally. Keep the program open and use Save workspace."); } });
    }).catch(() => { if (!cancelled) { sceneFailed.current = true; setError("Saved drawings could not be read. They were not replaced. Keep this project and use a new project for new work."); } });
    return () => {
      cancelled = true;
      stop?.();
    };
  }, [clipKey, editor, kv, runtime, engine, session.userId]);

  const historyKeys = useMemo(() => ({
    undo: () => { if ((lastEdit.current === "timeline" || !editor.get().canUndo) && timeline.get().canUndo) { timeline.undo(); return true; } return false; },
    redo: () => { if ((lastEdit.current === "timeline" || !editor.get().canRedo) && timeline.get().canRedo) { timeline.redo(); return true; } return false; },
  }), [editor, timeline]);
  const graphicClipboard = useRef<Annotation[]>([]);
  const previewRef = useRef<() => void>(() => undefined);
  const editorExtras = useMemo(() => ({ clipboard: graphicClipboard, frame: () => engine?.store.get().frame ?? 0, preview: () => previewRef.current() }), [engine]);
  const escapeTool = useCallback((next: ToolId) => { setTemplate(null); setTool(next); }, []);
  useEditorShortcuts(editor, escapeTool, modalOpen, historyKeys, editorExtras);
  // Pause blocks: the picture stops on a frame while its graphics play.
  const hold = useMemo(createHoldStore, []);
  // Frozen-frame animation preview: one clock, capped by the performance manager's preview rate.
  const motionPreview = useMemo(() => createMotionPreview({ now: () => performance.now(), request: (cb) => requestAnimationFrame(cb), cancel: (h) => cancelAnimationFrame(h), fps: () => runtime.performance.previewFps() }), [runtime]);
  usePreviewGuard(engine, motionPreview);
  const [template, setTemplate] = useState<LibraryItem | null>(null);
  const pickTool = useCallback((next: ToolId) => { setTemplate(null); setTool(next); }, []);
  const motionClipboard = useRef<Motion | null>(null);
  const [presets, setPresets] = useState<PresetDocument>(EMPTY_PRESETS);
  useEffect(() => { void kv.read(`motion-presets/${session.userId}.json`).catch(() => null).then((raw) => setPresets(restorePresets(raw))); }, [kv, session.userId]);
  const savePresets = useCallback((next: PresetDocument) => {
    setPresets(next);
    void kv.write(`motion-presets/${session.userId}.json`, serializePresets(next)).catch(() => setError("Your animation presets could not be saved on this computer."));
  }, [kv, session.userId]);
  previewRef.current = () => {
    if (!engine) return;
    engine.pause();
    const state = engine.store.get();
    const fps = state.frameRate > 0 ? state.frameRate : 30;
    const scene = editor.get().scene;
    const selected = scene.annotations.find(a => editor.get().selection.includes(a.id));
    if (!selected) return;
    const shown = presentedGraphic(selected, scenePauses(scene), fps);
    motionPreview.play(shown.startFrame / fps, previewLength(shown, fps));
  };
  const pausesRun = useCallback(() => !captureActive.current, []);
  usePausePlayback(engine, editor, hold, pausesRun);
  const holding = useHold(hold);
  const addPauseHere = () => {
    if (!sceneReady || !engine || engine.store.get().status !== "ready") return null;
    engine.pause();
    const frame = engine.store.get().frame;
    const existing = pausesOf(editor.get().scene).find((p) => p.frame === frame);
    if (existing) return existing.id;
    const id = crypto.randomUUID();
    editor.apply(addPause({ id, frame, seconds: DEFAULT_PAUSE_SECONDS }));
    setError(null);
    return id;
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
    if (!engine || engine.store.get().switchingSource) return;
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
    const probed = processor?.available ? await runtime.performance.resources.run('metadata', () => runtime.mediaProcessor.probe(picked)) : null;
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
    if (proxySettings.get().values.autoGenerate && proxies.available) { const entry = runtime.mediaIndex.get(key); if (entry) void proxies.enqueue(entry).catch(cause => setError(String(cause))); }
  };

  /** Brings several videos into the library; the first one ends up open. */
  const importFiles = async (files: readonly LocalMediaFile[]) => {
    for (const source of [...files].reverse()) { if (captureActive.current) break; await openMedia(source); }
  };
  const importRef = useRef(importFiles);
  importRef.current = importFiles;

  const openFile = async () => {
    if (captureActive.current || importing) return;
    setImporting(true);
    try {
      if (runtime.shell.pickVideoFiles) {
        const picked = await runtime.shell.pickVideoFiles();
        if (!picked.ok) return setError(picked.error.userMessage);
        await importFiles(picked.value);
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

  usePlayerShortcuts(exporting || modalOpen ? null : engine, freezeMs, () => void toggleFullscreen(), preferences.values);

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
    () => createStillExportEngine(pictureSource, getOverlay, captureVideo),
    [pictureSource, getOverlay, captureVideo],
  );

  const exportStill = async () => {
    if (!engine || engine.store.get().switchingSource) return;
    if (engine.store.get().playbackFile) { const original = await engine.switchSource(null); if (!original.ok) return setError(original.error.userMessage); }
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
      const based = rangeWithBasis({ start: exportStart, end: exportEnd }, video.frameRate, video.durationSeconds, (engine?.store.get().frameRateSource ?? "assumed") !== "assumed");
      setLibrary(addClip(library, { id: crypto.randomUUID(), file, start: based.start, end: based.end, duration: video.durationSeconds, folderId: saveFolder, timing: based.timing }));
      setClosedFolders((closed) => closed.filter((id) => id !== saveFolder));
      setError(null);
    } catch (cause) { setError(message(cause, "The clip could not be saved.")); }
  };

  /** Opens a saved clip for drawing: its source, its range, parked on its first frame. */
  const openClip = async (clip: LibraryClip) => {
    if (!engine || captureActive.current || engine.store.get().switchingSource) return;
    // A title slide has no footage: it is edited in the Export panel.
    if (clip.slide) { setActiveClip(clip.id); showPanel("export"); return; }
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
      const based = rangeWithBasis(range, video.frameRate, video.durationSeconds, (engine?.store.get().frameRateSource ?? "assumed") !== "assumed");
      setLibrary(retimeClip(library, id, { start: based.start, end: based.end }, based.timing));
      if (id === activeClip) { setExportStart(range.start); setExportEnd(range.end); }
      setError(null);
    } catch (cause) { setError(message(cause, "The clip could not be retimed.")); }
  };

  const addTimelineMarker = (): string | null => {
    if (!file || !engine) return null;
    const id = crypto.randomUUID();
    const marker: TimelineMarker = { id, sourcePath: file.path, time: engine.currentTime(), label: `Marker ${markersForSource(timelineDoc, file.path).length + 1}`, category: "review", color: "#e8a94a" };
    setTimeline((doc) => addMarker(doc, marker), "Add marker");
    return id;
  };

  const playlistToken = useRef(0);
  const playlistBusy = useRef(false);
  const playPlaylistRef = useRef<(playlistId: string, index?: number) => Promise<void>>(async () => undefined);
  playPlaylistRef.current = async (playlistId, index = 0) => {
    if (!engine || exporting) return;
    const playlist = timelineDoc.playlists.find((candidate) => candidate.id === playlistId);
    const clips = playlistClips(library, playlist);
    if (!playlist || !clips.length) { setError("Add at least one video clip to this playlist first."); return; }
    const token = ++playlistToken.current;
    const playAt = async (at: number): Promise<void> => {
      if (token !== playlistToken.current) return;
      const clip = clips[at];
      if (!clip) { setPlaylistPlayback(null); engine.pause(); return; }
      // Title slides remain exportable; the live player has no slide-only playback surface.
      if (clip.slide) return playAt(at + 1);
      setPlaylistPlayback({ playlistId, index: at });
      await openClip(clip);
      if (token !== playlistToken.current || engine.store.get().file?.path !== clip.file.path) return;
      if (at > 0 && playlist.gapSeconds > 0) {
        engine.pause();
        await new Promise<void>((resolve) => setTimeout(resolve, playlist.gapSeconds * 1000));
        if (token !== playlistToken.current) return;
      }
      await engine.seek(clip.start);
      if (token !== playlistToken.current) return;
      const result = await engine.play();
      if (!result.ok) setError(result.error.userMessage);
    };
    await playAt(index);
  };
  const playPlaylist = useCallback((playlistId: string, index = 0) => { void playPlaylistRef.current(playlistId, index); }, []);
  useEffect(() => {
    if (!engine || !playlistPlayback) return;
    const check = () => {
      const playlist = timelineDoc.playlists.find((candidate) => candidate.id === playlistPlayback.playlistId);
      const clips = playlistClips(library, playlist);
      const clip = clips[playlistPlayback.index];
      if (!clip || clip.slide || engine.store.get().currentTime < clip.end - 0.001 || playlistBusy.current) return;
      playlistBusy.current = true;
      void playPlaylistRef.current(playlistPlayback.playlistId, playlistPlayback.index + 1).finally(() => { playlistBusy.current = false; });
    };
    const stop = engine.store.subscribe(check);
    check();
    return stop;
  }, [engine, playlistPlayback, library, timelineDoc]);
  useEffect(() => () => { playlistToken.current += 1; }, []);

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
      if (modalOpen || captureActive.current || isTypingTarget(target) || event.ctrlKey || event.metaKey || event.altKey) return;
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
        try {
          const based = rangeWithBasis(event.key === "[" ? { start: time, end: clip.end } : { start: clip.start, end: time }, video.frameRate, video.durationSeconds, (engine?.store.get().frameRateSource ?? "assumed") !== "assumed");
          return retimeClip(lib, clipId, { start: based.start, end: based.end }, based.timing);
        } catch { return lib; }
      });
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [engine, modalOpen]);

  const exportVideo = async (playlistId?: string) => {
    if (!engine || !file || exporting || engine.store.get().switchingSource) return;
    const playlist = playlistId ? timelineDoc.playlists.find((candidate) => candidate.id === playlistId) : null;
    const playlistItems = playlist ? playlistClips(library, playlist) : [];
    if (playlistId && (!playlist || !playlistItems.length)) return setError("This playlist has no clips to export.");
    const jobs: ExportJob[] = playlist
      ? [{ fileName: playlistFileName(playlist), clips: playlistItems }]
      : ticked.length
        ? exportJobs(library, exportMode, exportQuality)
        : [{ fileName: `TeamCore-${exportQuality}.mp4`, clips: [{ id: "current", file, start: exportStart, end: exportEnd, duration: video.durationSeconds }] }];
    const rangeError = exportRangeError(exportStart, exportEnd, video.durationSeconds);
    if (!playlist && !ticked.length && rangeError) return setError(rangeError);
    if (!processor?.available) return setError(processor?.reason ?? "The bundled video processor is unavailable.");
    // Ask where to save before any rendering starts.
    const separate = !playlist && ticked.length > 0 && exportMode === "separate";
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
            const width = 1280;
            return renderAnnotationsPng(annotations, { width, height: (width * picture.height) / picture.width }, picture, clock, calibrations, pass);
          },
          renderSlide: renderSlidePng,
          renderCaption: renderCaptionPng,
          renderMotion: (annotations,picture,clocks,receive,calibrations,pass) => { const width = 1280; return renderAnnotationsFrames(annotations, { width, height: width*picture.height/picture.width }, picture, clocks, receive, calibrations, pass); },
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
    () => createChromaKeyForeground(pictureSource, () => chromaRef.current),
    [pictureSource],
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
      if (captureActive.current || activeTagsRef.current.length) throw new Error("Finish the running export or event before saving or switching projects.");
      editor.end();
      const scene = editor.get().scene;
      const source = engine?.store.get().file;
      const mode = source ? sceneSaveMode(engine?.store.get().status ?? "empty", sceneReady, sceneFailed.current, scene.clipKey === mediaKey(source)) : "preserve";
      if (mode === "wait") throw new Error("Drawings are still loading; wait before saving or switching projects.");
      if (mode === "write") await kv.write(sceneFile(scene.clipKey), JSON.stringify(scene));
      const revision = timeline.get().revision;
      await kv.write(`library/${session.userId}.json`, JSON.stringify(library));
      await kv.write(`project/${session.userId}.json`, serializeProjectSnapshot(library, timelineDoc));
      await kv.write(`tagging/${session.userId}.json`, JSON.stringify(boardRef.current));
      if (!source || mode === "write") await kv.write(`workspace/session-${session.userId}.json`, JSON.stringify({ ...workspaceSnapshot.current, source, scene: source ? scene : null }));
      await runtime.mediaIndex.flush();
      timeline.markSaved(revision);
      setSaveStatus(source && mode === "preserve" ? "Project saved; unreadable drawings preserved" : "Workspace saved locally");
      return true;
    } catch { setError("Your workspace could not be saved. Keep the program open and try Save workspace again."); return false; }
  };
  const saveRef = useRef(saveWorkspace); saveRef.current = saveWorkspace;
  useEffect(() => { onSaveReady?.(() => saveRef.current()); return () => onSaveReady?.(null); }, [onSaveReady]);
  useEffect(() => {
    if (file && video.status === "ready" && sceneReady) void kv.write(`workspace/session-${session.userId}.json`, JSON.stringify({ ...workspaceSnapshot.current, source: file, scene: editor.get().scene })).catch(() => setError("The open session could not be saved."));
  }, [file, activeClip, exportStart, exportEnd, chroma, drawStyle, video.status, sceneReady, editor, kv, session.userId]);
  const restored = useRef(false);
  useEffect(() => {
    if (!engine || !libraryReady || restored.current) return;
    restored.current = true;
    if (!runtime.shell.canReopenByPath()) return;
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
      if (saved.chroma && typeof saved.chroma.enabled === "boolean") setChroma({ ...DEFAULT_CHROMA_KEY, ...saved.chroma, pitch: restorePitchSample(saved.chroma.pitch) });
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
        if (await saveRef.current()) { await proxies.stop(); await window.destroy(); }
        closing = false;
      });
      if (cancelled) stop(); else unlisten = stop;
    }).catch(() => setError("Close protection could not be enabled; use Save workspace before closing."));
    return () => { cancelled = true; unlisten?.(); };
  }, [runtime.native, proxies]);
  // Videos dragged from the computer onto the window are imported like picked ones.
  useEffect(() => {
    if (!runtime.shell.onFileDrop) return;
    let stop: (() => void) | undefined;
    let cancelled = false;
    void runtime.shell.onFileDrop((event) => {
      if (event.type !== "drop") return setDropping(event.type === "over" && !captureActive.current);
      setDropping(false);
      if (captureActive.current) return setError("Finish or cancel the export before importing videos.");
      if (!event.files.length) return setError(event.skipped ? "Only video files can be imported (MP4, MOV, MKV, M4V, AVI, WebM)." : null);
      setImporting(true);
      void importRef.current(event.files).finally(() => setImporting(false));
    }).then((unlisten) => { if (cancelled) unlisten(); else stop = unlisten; }).catch(() => undefined);
    return () => { cancelled = true; stop?.(); };
  }, [runtime]);

  // Finds each remembered video on disk once, for its picture and to flag a moved file.
  const asked = useRef(new Set<string>());
  useEffect(() => {
    if (!runtime.shell.canReopenByPath()) return;
    for (const entry of recent) {
      if (asked.current.has(entry.path)) continue;
      asked.current.add(entry.path);
      void runtime.shell.openPath(entry.path).then((found) => {
        setSourceInfo((info) => ({ ...info, [entry.path]: found.ok && found.value.sizeBytes != null ? { url: found.value.sourceUrl } : { missing: true } }));
      });
    }
  }, [recent, runtime]);
  const sourceUrl = (path: string) => sources.current.get(path)?.sourceUrl ?? sourceInfo[path]?.url ?? (file?.path === path ? file.sourceUrl : null);

  const visibleClips = useMemo(() => new Set(filterClips(library, { query: clipQuery, sourcePath: sourceFilter }).map((c) => c.id)), [library, clipQuery, sourceFilter]);
  const filtering = clipQuery.trim() !== "" || sourceFilter != null;
  const manySources = useMemo(() => new Set(library.clips.filter((c) => !c.slide).map((c) => c.file.path)).size > 1, [library.clips]);

  const drag = useClipDrag((id, place, target) => {
    // In the export strip a clip only changes place; in the folder list it also joins the folder it lands in.
    setLibrary((lib) => dropClip(lib, id, place, target.closest(".clip-strip") != null));
    if (place.folderId) setClosedFolders((closed) => closed.filter((f) => f !== place.folderId));
  }, exporting);

  const commitRename = () => {
    const edit = renaming;
    setRenaming(null);
    if (!edit) return;
    try {
      if (edit.kind === "clip") setLibrary(renameClip(library, edit.id, edit.value));
      else {
        const before = library.folders.find((f) => f.id === edit.id)?.name;
        setLibrary(renameFolder(library, edit.id, edit.value));
        // An event button that still carries the folder's name follows it.
        if (before) setBoard((b) => ({ ...b, buttons: b.buttons.map((button) => (button.folderId === edit.id && button.label === before ? { ...button, label: edit.value.trim() } : button)) }));
      }
      setError(null);
    } catch (cause) { setError(message(cause, "The name could not be changed.")); }
  };
  const renameInput = (label: string) => renaming && (
    <input className="rename-input" aria-label={label} autoFocus value={renaming.value} data-no-drag
      onFocus={(e) => e.currentTarget.select()}
      onChange={(e) => setRenaming({ ...renaming, value: e.target.value })}
      onBlur={commitRename}
      onKeyDown={(e) => { e.stopPropagation(); if (e.key === "Enter") commitRename(); else if (e.key === "Escape") setRenaming(null); }} />
  );

  const removeVideo = (path: string, key: string, name: string) => {
    const use = sourceUse(library, path);
    const run = () => { setLibrary((lib) => removeSource(lib, path)); runtime.mediaIndex.remove(key); if (sourceFilter === path) setSourceFilter(null); };
    setConfirm({
      title: "Remove this video from the library?",
      text: use.clips ? `${name} and the ${use.clips} ${use.clips === 1 ? "clip" : "clips"} cut from it leave the library. The video file itself stays on this computer.` : `${name} leaves the library. The video file itself stays on this computer.`,
      action: use.clips ? `Remove video and ${use.clips} ${use.clips === 1 ? "clip" : "clips"}` : "Remove video",
      run,
    });
  };
  const deleteFolder = (folderId: string) => {
    const folder = library.folders.find((f) => f.id === folderId);
    if (!folder) return;
    const count = library.clips.filter((c) => c.folderId === folderId).length;
    const run = () => setLibrary((lib) => removeFolder(lib, folderId));
    if (!count) return run();
    setConfirm({ title: `Delete the folder “${folder.name}”?`, text: `Its ${count} ${count === 1 ? "clip is" : "clips are"} deleted with it. The videos they were cut from are not touched.`, action: `Delete folder and ${count} ${count === 1 ? "clip" : "clips"}`, run });
  };
  /** A moved or renamed video: choose where it is now; its clips and drawings follow. */
  const relinkVideo = async (oldPath: string, oldKey: string) => {
    const picked = await runtime.shell.pickVideoFile();
    if (!picked.ok) return setError(picked.error.userMessage);
    if (!picked.value) return;
    const next = picked.value;
    try {
      const probed = processor?.available ? await runtime.performance.resources.run('metadata', () => runtime.mediaProcessor.probe(next)) : null;
      const duration = probed?.ok && probed.value.durationSeconds > 0 ? probed.value.durationSeconds : undefined;
      const newKey = mediaKey(next);
      if (proxies.available) await proxies.relink(oldKey, newKey, next.path);
      setLibrary(relinkSource(library, oldPath, next, duration));
      const drawings = await kv.read(sceneFile(oldKey)).catch(() => null);
      if (drawings && !(await kv.read(sceneFile(newKey)).catch(() => null))) await kv.write(sceneFile(newKey), JSON.stringify({ ...JSON.parse(drawings), clipKey: newKey }));
      const old = runtime.mediaIndex.get(oldKey);
      if (old) {
        runtime.mediaIndex.upsert({ ...old, key: newKey, path: next.path, name: next.name, sizeBytes: next.sizeBytes ?? null, modifiedAt: next.modifiedAt ?? null, ...(duration ? { durationSeconds: duration } : {}) });
        runtime.mediaIndex.remove(oldKey);
      }
      sources.current.set(next.path, next);
      setSourceInfo((info) => ({ ...info, [next.path]: { url: next.sourceUrl } }));
      if (sourceFilter === oldPath) setSourceFilter(next.path);
      setError(null);
    } catch (cause) { setError(message(cause, "The video could not be linked again.")); }
  };

  // A message stays long enough to read, then leaves by itself.
  useEffect(() => {
    if (!error) return;
    const timer = setTimeout(() => setError(null), 12000);
    return () => clearTimeout(timer);
  }, [error]);

  const menuActions: MenuAction[] = [];
  const action = (label: string, run: () => void, options: Partial<Omit<MenuItem, "label" | "run">> = {}) => menuActions.push({ label, run, ...options, disabled: exporting || !!options.disabled });
  const sep = () => menuActions.push({ separator: true });
  let menuTitle: string | undefined;
  const selectedGraphic = context?.id ? editor.get().scene.annotations.find(a => a.id === context.id) : null;
  const contextClip = context?.id ? library.clips.find(c => c.id === context.id) : null;
  const contextSource = context?.region === "source" ? recent.find(e => e.path === context.id) : null;
  const contextFolder = context?.region === "folder" ? library.folders.find(f => f.id === context.id) : null;
  const panelNames = PANEL_NAMES;
  if (context?.region === "graphic" && selectedGraphic) {
    const ids = [selectedGraphic.id];
    menuTitle = selectedGraphic.kind.replace(/_/g, " ");
    action("Edit graphic", () => { editor.select(ids); showPanel("inspector"); }, { icon: "settings" });
    menuActions.push({ swatches: PALETTE.slice(0, 8), label: "Colour", current: selectedGraphic.style.stroke, disabled: exporting || !!selectedGraphic.locked, pick: (color) => editor.apply(update(ids, a => ({ ...a, style: { ...a.style, stroke: color } }))) });
    sep();
    action("Behind players", () => editor.apply(update(ids, a => ({ ...a, layer: "ground" }))), { checked: selectedGraphic.layer === "ground" });
    action("Above players", () => editor.apply(update(ids, a => ({ ...a, layer: "above" }))), { checked: selectedGraphic.layer === "above" });
    action("Bring to front", () => editor.apply(reorder(ids, "front")));
    action("Send to back", () => editor.apply(reorder(ids, "back")));
    sep();
    action("Duplicate", () => { const copied = duplicate(ids); editor.apply(copied.change); editor.select(copied.newIds); }, { hint: "Ctrl+D" });
    action("Copy", () => { graphicClipboard.current = copyOf(editor.get().scene, expandGroups(editor.get().scene, ids)); }, { hint: "Ctrl+C" });
    action("Preview animation", () => previewRef.current(), { disabled: !hasMotion(selectedGraphic.motion), hint: "Alt+P" });
    action("Bring forward", () => editor.apply(reorder(expandGroups(editor.get().scene, ids), "forward")));
    action("Send backward", () => editor.apply(reorder(expandGroups(editor.get().scene, ids), "backward")));
    if (selectedGraphic.groupId) action("Ungroup", () => editor.apply(ungroup(ids)), { hint: "Ctrl+Shift+G" });
    else action("Group selection", () => editor.apply(group(editor.get().selection)), { disabled: editor.get().selection.length < 2, hint: "Ctrl+G" });
    action(selectedGraphic.locked ? "Unlock" : "Lock", () => editor.apply(update(ids, a => ({ ...a, locked: !a.locked }))));
    sep();
    action("Delete graphic", () => editor.apply(remove(ids)), { disabled: !!selectedGraphic.locked, danger: true, hint: "Del" });
  } else if (context?.region === "clip" && contextClip) {
    menuTitle = contextClip.name;
    action(contextClip.slide ? "Edit title slide" : "Open clip", () => void openClip(contextClip), { icon: contextClip.slide ? "slide" : "film" });
    action("Rename", () => setRenaming({ kind: "clip", id: contextClip.id, value: contextClip.name }), { disabled: !layout.media || layout.focus });
    action("Duplicate", () => { try { setLibrary(duplicateClip(library, contextClip.id, crypto.randomUUID())); } catch (e) { setError(message(e, "The clip could not be copied.")); } });
    const time = engine?.currentTime() ?? 0;
    const canSplit = !contextClip.slide && file?.path === contextClip.file.path && time - contextClip.start >= 0.5 && contextClip.end - time >= 0.5;
    action("Split at playhead", () => { try { setLibrary(splitClip(library, contextClip.id, time, crypto.randomUUID())); } catch (e) { setError(message(e, "The clip could not be split.")); } }, { disabled: !canSplit });
    sep();
    for (const folder of library.folders.filter(f => f.id !== contextClip.folderId)) action(`Move to ${folder.name}`, () => setLibrary(dropClip(library, contextClip.id, { folderId: folder.id, after: true })));
    sep();
    action("Include in export", () => setLibrary(patchClip(library, contextClip.id, { selected: !contextClip.selected })), { checked: contextClip.selected });
    action("Export only this clip", () => { setLibrary(patchClip(selectClips(library, false), contextClip.id, { selected: true })); showPanel("export"); }, { icon: "export" });
    sep();
    action("Delete clip", () => setLibrary(removeClip(library, contextClip.id)), { danger: true });
  } else if (context?.region === "source" && contextSource) {
    const open = file?.path === contextSource.path;
    const use = sourceUse(library, contextSource.path);
    menuTitle = contextSource.name;
    action("Open video", () => void reopen(contextSource.path), { icon: "film", disabled: open || (!runtime.shell.canReopenByPath() && !sources.current.has(contextSource.path)) });
    action("Media information", () => setMediaInfo(contextSource.key), { icon: "settings" });
    action(`Show only its clips (${use.clips})`, () => setSourceFilter(sourceFilter === contextSource.path ? null : contextSource.path), { checked: sourceFilter === contextSource.path, disabled: !use.clips && sourceFilter !== contextSource.path });
    sep();
    if (runtime.shell.canReopenByPath()) action("Find the moved file…", () => void relinkVideo(contextSource.path, contextSource.key), { disabled: open });
    action("Remove from library", () => removeVideo(contextSource.path, contextSource.key, contextSource.name), { danger: true, disabled: open });
  } else if (context?.region === "folder" && contextFolder) {
    const clips = library.clips.filter(c => c.folderId === contextFolder.id);
    menuTitle = contextFolder.name;
    action("Save new clips here", () => setSaveFolder(contextFolder.id), { checked: saveFolder === contextFolder.id });
    action("Rename folder", () => setRenaming({ kind: "folder", id: contextFolder.id, value: contextFolder.name }));
    sep();
    action("Tick all its clips", () => setLibrary(selectClips(library, true, contextFolder.id)), { disabled: !clips.length });
    action("Untick all its clips", () => setLibrary(selectClips(library, false, contextFolder.id)), { disabled: !clips.length });
    action("Add a title slide here", () => { const id = crypto.randomUUID(); try { setLibrary(addSlide(library, { id, folderId: contextFolder.id, title: contextFolder.name })); setActiveClip(id); showPanel("export"); } catch (e) { setError(message(e, "The slide could not be added.")); } }, { icon: "slide" });
    sep();
    action("Delete folder", () => deleteFolder(contextFolder.id), { danger: true, disabled: library.folders.length < 2 });
  } else if (context?.region === "video") {
    action(video.playing ? "Pause" : "Play", () => void engine?.togglePlay(), { disabled: !file, hint: "Space", icon: video.playing ? "pause" : "play" });
    action("Add a pause on this frame", addPauseHere, { disabled: !file });
    action("Save this frame as a picture", () => void exportStill(), { disabled: !file });
    sep();
    action("Draw a 3D spotlight", () => { setTool("spotlight"); setLayout({ ...layout, tools: true, focus: false }); }, { disabled: !file, hint: "O", icon: "spotlight" });
    action("Read the pitch", () => { openPitch(); engine?.pause(); setError(null); setPitchMode("mark"); }, { disabled: !file, icon: "pitch" });
    sep();
    action("Reset zoom", () => engine?.setZoom({ scale: 1, x: 0, y: 0 }), { disabled: !file });
    action("Focus on the video", () => setLayout({ ...layout, focus: !layout.focus }), { checked: layout.focus, hint: "Shift+F" });
    action("Full screen", () => void toggleFullscreen(), { checked: fullscreen, hint: "F" });
    sep();
    action("Import videos…", () => void openFile(), { icon: "import" });
  } else if (context?.region === "timeline") {
    action("Mark clip start here", () => setExportStart(engine?.currentTime() ?? 0), { disabled: !file, hint: "[" });
    action("Mark clip end here", () => setExportEnd(engine?.currentTime() ?? 0), { disabled: !file, hint: "]" });
    action("Save start → end as a clip", saveClip, { disabled: !file });
    action("Add a pause on this frame", addPauseHere, { disabled: !file });
    sep();
    action("Export settings", () => showPanel("export"), { icon: "export" });
    action("Hide timeline", () => setLayout({ ...layout, timeline: false }));
  } else if (context?.region === "tools") {
    const state = editor.get();
    action("Select tool", () => setTool("select"), { hint: "V", checked: tool === "select" });
    action("Undo", () => editor.undo(), { disabled: !state.canUndo, hint: "Ctrl+Z" });
    action("Redo", () => editor.redo(), { disabled: !state.canRedo, hint: "Ctrl+Y" });
    sep();
    action("Graphic inspector", () => showPanel("inspector"), { icon: "settings" });
    action("Hide drawing tools", () => setLayout({ ...layout, tools: false }));
  } else {
    if (context?.region === "media") {
      action("Import videos…", () => void openFile(), { icon: "import" });
      action("New folder", () => newFolderRef.current?.focus(), { icon: "layers" });
      action("Tick every clip", () => setLibrary(selectClips(library, true)), { disabled: !library.clips.length });
      action("Untick every clip", () => setLibrary(selectClips(library, false)), { disabled: !ticked.length });
      if (filtering) action("Show all clips", () => { setClipQuery(""); setSourceFilter(null); });
      sep();
    }
    WORKSPACE_IDS.forEach((id, index) => action(`${WORKSPACE_NAMES[id]} workspace`, () => switchTo(id), { checked: workspace === id, hint: `Ctrl+${index + 1}` }));
    sep();
    for (const key of ["media", "inspector", "timeline", "tools", "tagging"] as const) action(panelNames[key], () => setLayout({ ...layout, [key]: !layout[key] || layout.focus, focus: false }), { checked: layout[key] && !layout.focus });
    sep();
    action("Focus on the video", () => setLayout({ ...layout, focus: !layout.focus }), { checked: layout.focus, hint: "Shift+F" });
    action("Restore this workspace", resetWorkspace);
    action("Keyboard shortcuts", () => setShortcutsOpen(true), { hint: "?" });
    action("Save workspace", () => void saveWorkspace(), { icon: "save", hint: "Ctrl+S" });
  }

  const panelShown = (tab: PanelTab) => panel === tab && layout.inspector && !layout.focus;
  const togglePanel = (tab: PanelTab) => { const hide = panelShown(tab); setLayout({ ...layout, panel: tab, inspector: !hide, focus: false }); };
  const railButton = (icon: Parameters<typeof StudioIcon>[0]["name"], text: string, label: string, active: boolean, run: () => void, disabled = false) => (
    <button type="button" className={`rail-button ${active ? "active" : ""}`} aria-label={label} aria-pressed={active} title={label} disabled={disabled} onClick={run}><StudioIcon name={icon} size={20} /><span>{text}</span></button>
  );
  const activeSlide = library.clips.find((c) => c.id === activeClip && c.slide);
  const activeClipName = library.clips.find((c) => c.id === activeClip && !c.slide)?.name ?? null;
  const videoRows = recent.map((entry) => ({ entry, info: mediaStatus(proxyState.jobs, entry.key, sourceInfo[entry.path]?.missing === true) }));
  const mediaNeedle = mediaQuery.trim().toLowerCase();
  const shownVideos = videoRows.filter((row) => matchesMediaFilter(row.info.status, mediaFilter) && (!mediaNeedle || row.entry.name.toLowerCase().includes(mediaNeedle)));
  const infoRow = mediaInfo ? videoRows.find((row) => row.entry.key === mediaInfo) ?? null : null;
  const signOut = () => { if (activeTagsRef.current.length) return setError("End the recording with Space before signing out."); void saveWorkspace().then(saved => { if (saved) onSignOut(); }); };

  // Program-wide keys: workspaces, focus, shortcut sheet, settings, save, import.
  const globalKeys = useRef<(event: KeyboardEvent) => void>(() => undefined);
  globalKeys.current = (event) => {
    if (modalOpen || confirm || captureActive.current) return;
    const combo = comboOf(event);
    const index = ["ctrl+1", "ctrl+2", "ctrl+3", "ctrl+4"].indexOf(combo);
    if (index >= 0) { event.preventDefault(); switchTo(WORKSPACE_IDS[index]!); return; }
    if (combo === "ctrl+s") { event.preventDefault(); void saveWorkspace(); return; }
    if (combo === "ctrl+,") { event.preventDefault(); setSettingsOpen("general"); return; }
    if (combo === "ctrl+i") { event.preventDefault(); void openFile(); return; }
    if (combo === "ctrl+m") { event.preventDefault(); addTimelineMarker(); return; }
    if (combo === "ctrl+enter") { event.preventDefault(); saveClip(); return; }
    if (combo === "ctrl+shift+enter") { event.preventDefault(); if (timelineDoc.activePlaylistId) playPlaylist(timelineDoc.activePlaylistId); return; }
    if (isTypingTarget(event.target)) return;
    if (combo === "alt+arrowleft" || combo === "alt+arrowright") {
      const markers = file ? markersForSource(timelineDoc, file.path) : [];
      if (markers.length && engine) {
        const time = engine.currentTime();
        const next = combo === "alt+arrowleft" ? [...markers].reverse().find((marker) => marker.time < time - 0.001) : markers.find((marker) => marker.time > time + 0.001);
        if (next) { event.preventDefault(); void engine.seek(next.time); }
      }
      return;
    }
    if (combo === "?") { event.preventDefault(); setShortcutsOpen(true); }
    else if (combo === "shift+f") { event.preventDefault(); setLayout((current) => ({ ...current, focus: !current.focus })); }
  };
  useEffect(() => { const onKey = (event: KeyboardEvent) => globalKeys.current(event); window.addEventListener("keydown", onKey); return () => window.removeEventListener("keydown", onKey); }, []);

  return (
    <div className={`shell ${fullscreen ? "theater" : ""} ${layout.focus ? "viewer-focus" : ""}`} ref={shellRef}
      style={{ "--media-width": `${layout.media && !layout.focus ? layout.mediaWidth : 0}px`, "--inspector-width": `${layout.inspector && !layout.focus ? layout.inspectorWidth : 0}px`, "--media-split": layout.media && !layout.focus ? "5px" : "0px", "--inspector-split": layout.inspector && !layout.focus ? "5px" : "0px", "--timeline-height": `${layout.timelineHeight}px` } as CSSProperties}
      onContextMenu={e => {
        e.preventDefault();
        const target = (e.target as HTMLElement).closest<HTMLElement>("[data-context]");
        const region = target?.dataset.context as MenuTarget["region"] | undefined;
        const id = target?.dataset.clip ?? target?.dataset.contextId;
        setContext({ region: region ?? "panels", ...(id ? { id } : {}), x: e.clientX, y: e.clientY });
      }}>
      <GraphicSelectionObserver store={editor} onSelect={showGraphicProperties} />
      <nav className="rail" aria-label="Studio sections">
        <div className="tc-mark" role="img" aria-label="TeamCore Studio">TC</div>
        {railButton("film", "Media", "Media library", layout.media && !layout.focus, () => setLayout({ ...layout, media: !layout.media || layout.focus, focus: false }))}
        {railButton("board", "Tagging", "Tagging board", layout.tagging && !layout.focus, () => setLayout({ ...layout, tagging: !layout.tagging || layout.focus, focus: false }))}
        {railButton("pen", "Tools", "Drawing tools", layout.tools && !layout.focus, () => setLayout({ ...layout, tools: !layout.tools || layout.focus, focus: false }))}
        <span className="rail-sep" />
        {railButton("layers", "Library", "Visualizations library", panelShown("library"), () => togglePanel("library"))}
        {railButton("settings", "Edit", "Graphics panel", panelShown("inspector"), () => togglePanel("inspector"))}
        {railButton("sparkle", "Effects", "Effects panel", panelShown("effects"), () => togglePanel("effects"))}
        {railButton("pitch", "Pitch", "Pitch panel", panelShown("settings"), () => togglePanel("settings"))}
        {railButton("export", "Export", "Export panel", panelShown("export"), () => togglePanel("export"))}
        {railButton("monitor", "Monitor", "Performance monitor", panelShown("monitor"), () => togglePanel("monitor"))}
        <span className="spacer" />
        {railButton("keyboard", "Keys", "Keyboard shortcuts (?)", shortcutsOpen, () => setShortcutsOpen(true))}
        {railButton("settings", "Settings", "Settings Center (Ctrl + ,)", settingsOpen !== false, () => setSettingsOpen("general"), exporting)}
        {railButton("save", "Save", "Save workspace (Ctrl + S)", false, () => void saveWorkspace(), exporting)}
        {railButton("logout", "Sign out", "Sign out", false, signOut, exporting)}
      </nav>
      <header className="topbar">
        {projectControl}
        <div className="project-crumb" title={file?.path ?? "Import a match video to start"}><strong>{file?.name ?? "No video open"}</strong><small>{recent.length} {recent.length === 1 ? "video" : "videos"} · {library.clips.length} {library.clips.length === 1 ? "clip" : "clips"}</small></div>
        <span className="header-divider" />
        <WorkspaceTabs active={workspace} onSwitch={switchTo} />
        <WorkspaceControls layout={layout} onLayout={setLayout} onReset={resetWorkspace} />
        <span className="spacer" />
        <button type="button" aria-label="Import videos" title="Import videos (Ctrl + I)" onClick={() => void openFile()} disabled={!engine || exporting || importing}>
          <StudioIcon name="import" size={15} /> {importing ? "Importing…" : "Import"}
        </button>
        <button type="button" aria-pressed={layout.focus} title="Hide every panel around the video (Shift + F)" onClick={() => setLayout({ ...layout, focus: !layout.focus })}><StudioIcon name="focus" size={15} /> {layout.focus ? "Restore panels" : "Focus video"}</button>
        <button className="primary export-top" disabled={!file || exporting} onClick={() => showPanel("export")}><StudioIcon name="export" size={15} /> {exporting ? "Exporting…" : "Export"}</button>
        <span className="avatar" title={session.email ?? session.userId} aria-label={`Signed in as ${session.email ?? session.userId}`}>{(session.email ?? "U").slice(0, 1).toUpperCase()}</span>
      </header>

      <div className="body">
        {layout.media && !layout.focus && <aside className="media-sidebar" data-context="media" aria-label="Organizer">
          <div className="organizer-heading"><span>ORGANIZER</span><small>Videos &amp; clips</small></div>
          <section className="source-bin" aria-label="Match videos">
            <div className="panel-heading"><StudioIcon name="film" /><span>Match videos</span><span className="muted">{recent.length}</span><button type="button" className="ghost heading-action" aria-label="Import match videos" title="Import videos (Ctrl + I)" disabled={!engine || exporting || importing} onClick={() => void openFile()}><StudioIcon name="import" size={14} /></button></div>
            {recent.length === 0 && <button className="import-tile" disabled={!engine || exporting || importing} onClick={() => void openFile()}><StudioIcon name="import" size={22} /><strong>{importing ? "Importing…" : "Import match videos"}</strong><span>Choose files, or drop them on the window</span></button>}
            {recent.length > 1 && <div className="clip-search"><input type="search" aria-label="Search videos" placeholder="Search videos…" value={mediaQuery} onChange={(e) => setMediaQuery(e.target.value)} /></div>}
            {recent.length > 0 && <div className="filter-chips" role="group" aria-label="Filter videos by status">{(Object.keys(MEDIA_FILTER_NAMES) as MediaFilter[]).map((key) => { const count = videoRows.filter((row) => matchesMediaFilter(row.info.status, key)).length; return <button type="button" key={key} aria-pressed={mediaFilter === key} className={mediaFilter === key ? "active" : ""} disabled={key !== "all" && !count && mediaFilter !== key} onClick={() => setMediaFilter(key)}>{MEDIA_FILTER_NAMES[key]}<span>{count}</span></button>; })}</div>}
            {shownVideos.map(({ entry, info }) => {
              const use = sourceUse(library, entry.path);
              const reachable = runtime.shell.canReopenByPath() || sources.current.has(entry.path);
              const missing = info.status === "missing";
              const active = file?.path === entry.path;
              return (
                <div key={entry.key} className={`source-card ${active ? "active" : ""} ${missing ? "missing" : ""}`} data-context="source" data-context-id={entry.path}>
                  <button type="button" className="source-open" aria-label={`Open ${entry.name}`} aria-current={active} disabled={exporting || importing || video.switchingSource || !reachable || missing} title={missing ? "This file was moved or deleted. Right-click to find it again." : reachable ? entry.path : "Import this file again in the browser preview"} onClick={() => void reopen(entry.path)}>
                    <VideoThumb performance={runtime.performance} url={missing ? null : sourceUrl(entry.path)} time={Math.min(entry.durationSeconds * 0.1, 30)} id={entry.key} />
                    <span className="source-text"><strong>{entry.name}</strong><small>{formatClock(entry.durationSeconds)} · {entry.height}p</small><span className={`status-chip ${info.status}`}>{info.label}</span></span>
                  </button>
                  <button type="button" className={`source-count ${sourceFilter === entry.path ? "on" : ""}`} aria-pressed={sourceFilter === entry.path} aria-label={`Show only clips from ${entry.name}`} disabled={!use.clips && sourceFilter !== entry.path} title="Show only the clips cut from this video" onClick={() => setSourceFilter(sourceFilter === entry.path ? null : entry.path)}>{use.clips}</button>
                </div>
              );
            })}
            {recent.length > 0 && !shownVideos.length && <p className="folder-empty">No video matches this filter.</p>}
          </section>
          <details className="proxy-manager"><summary><span>Proxy manager</span><span className="muted">{proxyState.jobs.filter((j) => j.state === "Processing").length} running · {proxyState.jobs.filter((j) => j.state === "Queued").length} queued</span></summary>
            <ProxyLibrary manager={proxies} settings={proxySettings} entries={recent} engine={engine} blocked={exporting || importing || video.switchingSource || activeTags.length > 0} onError={setError} onConfirm={setConfirm} />
          </details>
          <section className="clip-library" aria-label="Clip folders" data-context="media">
            <div className="panel-heading"><StudioIcon name="layers" /><span>Clips</span><span className="muted">{ticked.length}/{library.clips.length} ticked</span></div>
            <div className="clip-search">
              <input type="search" aria-label="Search clips" placeholder="Search clips…" value={clipQuery} onChange={(e) => setClipQuery(e.target.value)} />
              {filtering && <button type="button" className="ghost" aria-label="Show all clips" title="Show all clips" onClick={() => { setClipQuery(""); setSourceFilter(null); }}>×</button>}
            </div>
            {sourceFilter && <p className="filter-note" role="status">Only clips from <strong>{recent.find((e) => e.path === sourceFilter)?.name ?? "one video"}</strong></p>}
            <div className="row library-actions">
              <button type="button" disabled={exporting || !library.clips.length} onClick={() => setLibrary(selectClips(library, true))}>Select all</button>
              <button type="button" disabled={exporting || !ticked.length} onClick={() => setLibrary(selectClips(library, false))}>Clear</button>
            </div>
            {library.folders.map((folder) => {
              const all = library.clips.filter((c) => c.folderId === folder.id);
              const clips = all.filter((c) => visibleClips.has(c.id));
              if (filtering && !clips.length) return null;
              const open = filtering || !closedFolders.includes(folder.id);
              const editing = renaming?.kind === "folder" && renaming.id === folder.id;
              return (
                <div className="folder" key={folder.id}>
                  <div className={`folder-head ${saveFolder === folder.id ? "target" : ""}`} data-context="folder" data-context-id={folder.id} data-drop-folder={folder.id}>
                    <input type="checkbox" aria-label={`Select folder ${folder.name}`} checked={all.length > 0 && all.every((c) => c.selected)} disabled={exporting || !all.length} onChange={(e) => setLibrary(selectClips(library, e.target.checked, folder.id))} />
                    {editing ? renameInput(`Name of folder ${folder.name}`) : (
                      <button type="button" className="folder-name" aria-expanded={open} title="Double-click to rename" onDoubleClick={() => setRenaming({ kind: "folder", id: folder.id, value: folder.name })} onClick={() => setClosedFolders(open ? [...closedFolders, folder.id] : closedFolders.filter((id) => id !== folder.id))}>
                        <span className="chevron">{open ? "▾" : "▸"}</span>{folder.name}
                      </button>
                    )}
                    <span className="muted">{filtering ? `${clips.length}/${all.length}` : all.length}</span>
                    {library.folders.length > 1 && <button type="button" className="ghost" aria-label={`Delete folder ${folder.name}`} disabled={exporting} onClick={() => deleteFolder(folder.id)}>×</button>}
                  </div>
                  {open && clips.map((clip) => (
                    <div data-context="clip" data-clip={clip.id} data-drop-clip={clip.id} data-drop-axis="y" className={`clip-row ${activeClip === clip.id ? "active" : ""}`} key={clip.id} onPointerDown={drag.begin(clip.id, clip.name)}>
                      <input type="checkbox" aria-label={`Select ${clip.name}`} checked={clip.selected} disabled={exporting} onChange={(e) => setLibrary(patchClip(library, clip.id, { selected: e.target.checked }))} />
                      <ClipThumb performance={runtime.performance} clip={clip} />
                      {renaming?.kind === "clip" && renaming.id === clip.id ? renameInput(`Name of ${clip.name}`) : (
                        <button type="button" className="clip-open" aria-label={`Edit ${clip.name}`} disabled={exporting} title="Click to open · double-click to rename · drag to reorder or move to a folder" onDoubleClick={() => setRenaming({ kind: "clip", id: clip.id, value: clip.name })} onClick={() => void openClip(clip)}>
                          <strong>{clip.name}</strong>
                          <small>{clip.slide ? `Title slide · ${(clip.end - clip.start).toFixed(1)}s` : `${formatClock(clip.start)} → ${formatClock(clip.end)}`}</small>
                          {manySources && !clip.slide && <small className="clip-source">{clip.file.name}</small>}
                        </button>
                      )}
                      <button type="button" className="ghost" data-no-drag aria-label={`Remove ${clip.name}`} disabled={exporting} onClick={() => setLibrary(removeClip(library, clip.id))}>×</button>
                    </div>
                  ))}
                  {open && !clips.length && <p className="folder-empty">No clips yet · drop a clip here</p>}
                </div>
              );
            })}
            {filtering && !visibleClips.size && <p className="folder-empty">No clip matches this search.</p>}
            <form className="new-folder" onSubmit={(e) => { e.preventDefault(); createFolder(); }}>
              <input ref={newFolderRef} aria-label="New folder name" placeholder="New folder…" value={newFolder} disabled={exporting} onChange={(e) => setNewFolder(e.target.value)} />
              <button type="submit" disabled={exporting || !newFolder.trim()}>Add</button>
            </form>
          </section>
        </aside>}

        {layout.media && !layout.focus && <ResizeHandle label="Resize media library" value={layout.mediaWidth} min={170} max={480} initial={DEFAULT_LAYOUT.mediaWidth} onChange={mediaWidth => setLayout({ ...layout, mediaWidth })} />}
        {layout.inspector && !layout.focus && <aside className="inspector-sidebar" data-context="panels" aria-label="Visualizations and properties">
          <div className="panel-tabs" role="tablist" aria-label="Side panel">{PANEL_TABS.map(tab => <button key={tab} role="tab" aria-selected={panel === tab} className={panel === tab ? "active" : ""} onClick={() => setLayout({ ...layout, panel: tab })}>{PANEL_TAB_NAMES[tab]}</button>)}<button type="button" className="ghost panel-close" aria-label="Hide side panel" title="Hide side panel" onClick={() => setLayout({ ...layout, inspector: false })}>×</button></div>
          <div className="panel-content" role="tabpanel" aria-label={panel} inert={exporting && panel !== "export"}>
          {panel === "library" && <VisualizationsLibrary template={template} tool={tool} disabled={!file || !sceneReady || exporting} onLibrary={entry => { setTemplate(entry); setTool(entry.tool); }} onTool={pickTool} />}
          {panel === "inspector" && engine && <><div className="panel-heading"><StudioIcon name="settings" /><span>Graphic inspector</span></div><GraphicInspectorSections
            appearance={<PropertiesPanel store={editor} engine={engine} style={drawStyle} onStyle={setDrawStyle} textRef={textRef} tool={tool} />}
            motion={<MotionPanel store={editor} engine={engine} hold={hold} preview={motionPreview} presets={presets} onPresets={savePresets} clipboard={motionClipboard} />}
            freezes={<PausePanel store={editor} engine={engine} />}
            objects={<LayersPanel store={editor} engine={engine} />}
          /></>}
          {panel === "effects" && <><div className="panel-heading"><StudioIcon name="spotlight" /><span>Pitch compositing</span></div><ChromaKeyPanel settings={chroma} onChange={setChroma} disabled={!file || exporting} getFrame={() => engine?.frameSource() ?? null} /></>}
          {panel === "settings" && engine && <><div className="panel-heading"><StudioIcon name="settings" /><span>Pitch &amp; source</span></div><PitchPanel store={editor} engine={engine} setup={pitchSetup} onSetup={setPitchSetup} mode={pitchMode} onMode={mode => { setError(null); setPitchMode(mode); }} grid={pitchGrid} onGrid={setPitchGrid} disabled={!file || exporting} draft={pitchDraft} /><label className="field">Manual camera tilt · {drawStyle.cameraTilt ?? 32}°<input aria-label="Manual camera tilt" type="range" min={15} max={90} value={drawStyle.cameraTilt ?? 32} onChange={e => {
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
          {panel === "monitor" && <PerformanceMonitor manager={runtime.performance} proxies={proxies} onSettings={() => setSettingsOpen("hardware")} />}
          {engine && <EngineError engine={engine} />}
          </div>
        </aside>}

        {layout.inspector && !layout.focus && <div className="right-split"><ResizeHandle label="Resize inspector" value={layout.inspectorWidth} min={220} max={500} reverse initial={DEFAULT_LAYOUT.inspectorWidth} onChange={inspectorWidth => setLayout({ ...layout, inspectorWidth })} /></div>}
        <main className={`stage ${exporting ? "exporting" : ""}`}>
          <div className="viewer-heading"><div><span className="viewer-filename">{activeClipName ?? file?.name ?? "No video open"}</span>{activeClipName && <span className="muted">clip · {file?.name}</span>}</div>{file && <PitchChip store={editor} engine={engine ?? PLACEHOLDER} onOpen={openPitch} />}<span className="viewer-spec">{file ? `${video.width} × ${video.height} · ${video.frameRate.toFixed(2)} fps` : "Local video · Original quality"}</span></div>
          <Viewer
            engine={engine ?? PLACEHOLDER}
            videoRef={videoRef}
            cleaner={cleaner}
            onSize={onSize}
            overlay={
              engine && file && sceneReady && box.width > 0 ? (
                <EditorStage
                  performance={runtime.performance}
                  store={editor}
                  engine={engine}
                  width={box.width}
                  height={box.height}
                  tool={tool}
                  onToolChange={setTool}
                  style={drawStyle}
                  foreground={foreground}
                  foregroundRevision={chroma}
                  stageRef={stageRef}
                  onEditText={() => textRef.current?.focus()}
                  pitchMode={exporting ? "off" : pitchMode}
                  pitchSetup={pitchSetup}
                  showPitchGrid={pitchGrid}
                  onPitchMode={setPitchMode}
                  onPitchInfo={setPitchDraft}
                  pitchPicture={pictureSource}
                  onPitchError={message => setError(message || null)}
                  hold={hold}
                  preview={motionPreview}
                  template={template}
                  onContext={(id, x, y) => setContext({ region: id ? "graphic" : "video", ...(id ? { id } : {}), x, y })}
                />
              ) : null
            }

          >
            <RecordingBadges engine={engine ?? PLACEHOLDER} tags={activeTags} board={board} />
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
          <div style={{ display: layout.tools && !layout.focus ? undefined : "none" }} data-context="tools" className={`tool-dock ${!file ? "tools-inactive" : ""}`} inert={!file || !sceneReady || exporting}>
            <ToolBar tool={tool} onTool={pickTool} onOpenLibrary={() => showPanel("library")} store={editor} />
            <QuickStyle store={editor} style={drawStyle} onStyle={setDrawStyle} tool={tool} onMore={showGraphicProperties} />
          </div>
          {engine && (
            <div className="controls" data-context="timeline">
              {layout.timeline && !layout.focus && <ResizeHandle label="Resize coding timeline" value={layout.timelineHeight} min={120} max={650} vertical reverse initial={DEFAULT_LAYOUT.timelineHeight} onChange={timelineHeight => setLayout({ ...layout, timelineHeight })} />}
              <div className="timeline-scroll" style={{ display: layout.timeline && !layout.focus ? undefined : "none" }}>
              <EditTimeline performance={runtime.performance} engine={engine} editor={editor} hold={hold} preview={motionPreview} onAddPause={addPauseHere} start={exportStart} end={exportEnd} library={library} timeline={timelineDoc} board={board} activeTags={activeTags} activeClip={activeClip} ticked={ticked} folderId={saveFolder} onFolder={setSaveFolder} onSave={saveClip} onMove={(id, direction) => setLibrary(moveSelectedClip(library, id, direction))} onUntick={(id) => setLibrary(patchClip(library, id, { selected: false }))} onOpen={(clip) => void openClip(clip)} onRetime={retimeFromTimeline} onTimeline={setTimeline} onAddMarker={addTimelineMarker} onPlayPlaylist={playPlaylist} onExportPlaylist={(id) => void exportVideo(id)} playlistPlayback={playlistPlayback} dragClip={drag.begin} disabled={exporting || !sceneReady} />
              </div>
              <Transport
                engine={engine}
                cleaner={cleaner}
                fullscreen={fullscreen}
                onFullscreen={() => void toggleFullscreen()}
                freezeMs={freezeMs}
                onFreezeMs={setFreezeMs}
                preferences={preferences.values}
                source={<ProxyPlayback performance={runtime.performance} manager={proxies} engine={engine} blocked={exporting || importing || activeTags.length > 0} onError={setError} />}
              />
            </div>
          )}
        </main>
      </div>

      {file && boardReady && layout.tagging && !layout.focus && (
        <ClockTaggingBoard
          engine={engine ?? PLACEHOLDER}
          board={board}
          onBoard={updateBoard}
          folders={library.folders}
          active={activeTags}
          counts={Object.fromEntries(library.folders.map((f) => [f.id, library.clips.filter((c) => c.folderId === f.id && c.file.path === file.path).length]))}
          disabled={exporting}
          onPress={pressTag}
          onAdd={addTagButton}
        />
      )}

      {settingsOpen !== false && <SettingsCenter initialSection={settingsOpen} tagButtons={board.buttons} workspace={workspace} onWorkspace={switchTo} onResetWorkspace={resetWorkspace} performanceSettings={performanceSettings} proxySettings={proxySettings} proxies={proxies} app={appSettings} project={projectSettings} runtime={runtime} layout={layout} onLayout={setLayout} onClose={() => setSettingsOpen(false)} onOpenPanel={showPanel} onSave={() => void saveWorkspace()} />}
      {shortcutsOpen && <ShortcutSheet tagButtons={board.buttons} onClose={() => setShortcutsOpen(false)} />}
      {infoRow && <MediaInfo entry={infoRow.entry} status={infoRow.info} clips={sourceUse(library, infoRow.entry.path).clips} proxy={proxies.latest(infoRow.entry.key)} onClose={() => setMediaInfo(null)} />}
      <ContextMenu target={context} title={menuTitle} actions={menuActions} onClose={closeContext} />
      <ConfirmDialog ask={confirm} onClose={() => setConfirm(null)} />
      {drag.layer}
      {error && <div className="studio-toast" role="alert"><span>{error}</span><button type="button" className="ghost" aria-label="Dismiss message" onClick={() => setError(null)}>×</button></div>}
      {dropping && <div className="drop-overlay" role="status"><StudioIcon name="import" size={40} /><strong>Drop to import</strong><span>Videos are added to this project's library</span></div>}
      <footer className="statusbar"><PerformanceDashboard manager={runtime.performance} proxies={proxies} /><span role="status">{saveStatus}</span>
        <span className="spacer" />
        <span><span className={`dot ${runtime.native ? "on" : ""}`} /> {runtime.native ? "Desktop window" : "Browser preview"}</span>
        <span>Video processing {processor?.available ? `ready (${processor.version ?? "FFmpeg"})` : "not installed"}</span>
        <span title="Videos, clips, drawings and settings stay on this computer. Nothing is uploaded.">Local only</span>
      </footer>
    </div>
  );
}

function EngineError({ engine }: { engine: VideoEngine }) {
  const state = useVideoSelection(engine.store, errorVideo);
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
import type { Annotation, AnnotationStyle } from "../core/contracts/telestration-engine";
import { createEditorStore, emptyScene, type EditorStore } from "../editor/document";
import { useEditorState } from "../editor/editor-stage";
import { EditorStage, type PitchDraftInfo, type PitchMode } from "../editor/editor-stage";
import { PitchPanel } from "./pitch-panel";
import { activeCalibration, DEFAULT_PITCH_SETUP, type PitchSetup } from "../editor/pitch-calibration";
import { LayersPanel, PausePanel, PropertiesPanel, QuickStyle, ToolBar, useEditorShortcuts } from "../editor/editor-panels";
import { MediaInfo } from "./media-info";
import { autosaveScene, loadScene, loadWorkspaceScene, sceneSaveMode } from "../editor/scene-persistence";
import { DEFAULT_STYLE, PALETTE, type ToolId } from "../editor/tools";

/** Always-visible state of the pitch reading at the current moment; opens the pitch panel. */
function PitchChip({ store, engine, onOpen }: { store: EditorStore; engine: VideoEngine; onOpen: () => void }) {
  const { scene } = useEditorState(store);
  const select = useCallback((state: import('../core/video/video-store').VideoState) => ({ read: !!activeCalibration(scene.calibrations, state.frame, state.frameRate) }), [scene.calibrations]);
  const { read } = useVideoSelection(engine.store, select);
  return <button type="button" className={`pitch-chip ${read ? "on" : ""}`} onClick={onOpen} title="Pitch reading at this moment · open the Pitch panel">{read ? "PITCH READ" : "PITCH NOT READ"}</button>;
}

function RecordingBadges({ engine, tags, board }: { engine: VideoEngine; tags: readonly ActiveTag[]; board: TagBoard }) {
  const select = useCallback((state: import('../core/video/video-store').VideoState) => ({ now: tags.length ? state.currentTime : 0 }), [tags.length]);
  const { now } = useVideoSelection(engine.store, select);
  return <>{tags.map(tag => <div className="badge rec" key={tag.buttonId} role="status"><span className="rec-dot" />REC · {board.buttons.find(button => button.id === tag.buttonId)?.label ?? 'Event'} <span className="time">{formatClock(Math.max(0, now - tag.start))}</span></div>)}</>;
}
function ClockTaggingBoard({ engine, ...props }: Omit<import('react').ComponentProps<typeof TaggingBoard>, 'now'> & { engine: VideoEngine }) {
  const select = useCallback((state: import('../core/video/video-store').VideoState) => ({ now: props.active.length ? state.currentTime : 0 }), [props.active.length]);
  const { now } = useVideoSelection(engine.store, select);
  return <TaggingBoard {...props} now={now} />;
}
