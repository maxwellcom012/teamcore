import type { PerformanceManager } from '../services/performance/manager';
import { createPreviewSelection } from '../core/performance/preview';
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type RefObject } from "react";
import { Arrow, Circle, Ellipse, Group, Image as KImage, Layer, Line, Path, Rect, Stage, Text, Transformer } from "react-konva";
import type Konva from "konva";
import type { KonvaEventObject } from "konva/lib/Node";
import {
  isVisibleAt,
  type Annotation,
  type AnnotationLayer,
  type AnnotationStyle,
  type BoxAnnotation,
  type PitchCalibration,
  type PlayerForegroundProvider,
  type Point,
} from "../core/contracts/telestration-engine";
import type { VideoEngine } from "../core/contracts";
import { useVideoState } from "../ui/player";
import { add, expandGroups, newId, saveCalibration, translate, update, type EditorStore } from "./document";
import { poseAt, poseTransform, withPoseStyle } from "./motion";
import type { MotionPose } from "../core/motion/evaluate";
import { usePreview, type MotionPreview } from "./motion-preview";
import { applyLibraryItem, type LibraryItem } from "./library";
import { activeCalibration, addPin, asPinReading, measuredBetween, dragPin, readingState, outlineHandles, removePin, settle, snapToMarkings, startReading, toImage as pitchToImage, type PitchSetup, formatMetres, gridLines, groundEllipse, groundRectangle, pitchView, pitchViews, viewFor, type PitchView } from "./pitch-calibration";
import { paintIn, snapToPaint } from "./pitch-lines";
import { arrowHead, cubicAt, dashArray, simplify } from "./geometry";
import { createAnnotation, largeEnough, minimumPoints, TOOLS, type ToolId } from "./tools";
import { squareEndpoint } from "./box-constraint";
import { easeOut, entrancePhase, partialPath } from "./presentation";
import { BroadcastShape, hasOwnMotion, isBroadcastKind, StageDim } from "./broadcast-shapes";
import { loopPhase, dimSources, groundItems, splitsAcrossPlayers, topItems, type RenderPart } from "./materials";
import { holdOn, useHold, type HoldStore } from "./hold";
import { pausesOf, posed, presentAt, presented, shownAt, trackOffset, withTrackKey } from "./timing";

export function useEditorState(store: EditorStore) {
  return useSyncExternalStore(store.subscribe, store.get, store.get);
}

export function rgba(hex: string, alpha: number): string {
  const h = hex.replace("#", "");
  const full = h.length === 3 ? h.split("").map((c) => c + c).join("") : h.padEnd(6, "0");
  const n = Number.parseInt(full.slice(0, 6), 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${Math.min(1, Math.max(0, alpha))})`;
}

function isLight(hex: string): boolean {
  const n = Number.parseInt(hex.replace("#", "").padEnd(6, "0").slice(0, 6), 16);
  return 0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255) > 150;
}

/** Object ids are random and often start with a digit, which text selectors cannot match: compare the id itself. */
const nodeById = (stage: Konva.Stage, id: string) => stage.findOne((node: Konva.Node) => node.id() === id);

const LAYERS: readonly AnnotationLayer[] = ["ground", "above", "screen"];
const HANDLE = "#38bdf8";

interface Props {
  performance: PerformanceManager;
  store: EditorStore;
  engine: VideoEngine;
  width: number;
  height: number;
  tool: ToolId;
  onToolChange: (tool: ToolId) => void;
  style: AnnotationStyle;
  foreground: PlayerForegroundProvider;
  /** Refresh the reused matte canvas when isolation controls change on a paused frame. */
  foregroundRevision?: unknown;
  stageRef: RefObject<Konva.Stage | null>;
  onEditText: () => void;
  onContext?: (id: string | null, x: number, y: number) => void;
  /** Where playback is inside a pause block. */
  hold: HoldStore;
  /** Frozen-frame animation preview clock. */
  preview: MotionPreview;
  /** Library entry the next drawn graphic becomes. */
  template?: LibraryItem | null;
  /** mark = the next four clicks are pitch corners; adjust = the corners can be dragged. */
  pitchMode?: PitchMode;
  pitchSetup?: PitchSetup;
  showPitchGrid?: boolean;
  onPitchMode?: (mode: PitchMode) => void;
  onPitchInfo?: (info: PitchDraftInfo) => void;
  onPitchError?: (message: string) => void;
  /** The video picture as shown now; the painted lines are looked for in it. */
  pitchPicture?: () => CanvasImageSource | null;
}

/** "undo" and "reset" are one-shot commands that return to "adjust". */
export type PitchMode = "off" | "mark" | "adjust" | "save" | "undo" | "reset" | "snap";
export interface PitchDraftInfo { readonly pins: number; readonly exact: boolean; readonly ready: boolean; /** Result of the last match to the painted lines. */ readonly paint?: { readonly ok: boolean; readonly text: string } }

export function EditorStage({ performance, store, engine, width, height, tool, onToolChange, style, foreground, foregroundRevision, stageRef, onEditText, onContext, hold, preview: motionPreview, template = null, pitchMode = "off", pitchSetup, showPitchGrid = false, onPitchInfo, onPitchMode, onPitchError, pitchPicture }: Props) {
  const previewFps = useSyncExternalStore(performance.subscribe, performance.previewFps, performance.previewFps);
  const preview = useMemo(() => createPreviewSelection(engine.store, previewFps), [engine, previewFps]);
  const video = useSyncExternalStore(preview.subscribe, preview.get, preview.get);
  const { scene, selection } = useEditorState(store);
  const [draft, setDraft] = useState<Point[] | null>(null);
  const [cursor, setCursor] = useState<Point | null>(null);
  const [fgImage, setFgImage] = useState<CanvasImageSource | null>(null);
  const trRef = useRef<Konva.Transformer | null>(null);
  const fgLayerRef = useRef<Konva.Layer | null>(null);
  const dragOrigins = useRef(new Map<string, { x: number; y: number }>());
  const def = TOOLS.find((t) => t.id === tool)!;
  const W = width;
  const H = height;
  const frame = video.frame;
  const [pitchDraft, setPitchDraft] = useState<PitchCalibration | null>(null);
  const [paint, setPaint] = useState<{ ok: boolean; text: string } | null>(null);
  // Live move of graphics that are also painted outside their own node (stage darkening, raised name cards).
  const [dragShift, setDragShift] = useState<{ ids: readonly string[]; dx: number; dy: number } | null>(null);
  const views = useMemo(() => pitchViews(scene.calibrations), [scene.calibrations]);
  // The pitch reading in force at this moment; new drawings follow it.
  const reading = activeCalibration(scene.calibrations, frame, video.frameRate);

  useEffect(() => {
    if (pitchMode !== "adjust" && pitchMode !== "snap" && pitchMode !== "save") setPaint(null);
    if (pitchMode === "snap") {
      const source = pitchPicture?.() ?? null, mask = source ? paintIn(source) : null;
      const result = pitchDraft && mask ? snapToPaint(pitchDraft, mask) : null;
      if (result) {
        setPitchDraft(result.calibration);
        const wider = pitchDraft && result.calibration.pitchWidth !== pitchDraft.pitchWidth ? ` · pitch width read as ${result.calibration.pitchWidth} m` : "";
        setPaint({ ok: true, text: `Matched to the painted lines · ${result.matched} of ${result.seen} outline points on paint · typically ${result.gap.toFixed(1)} px away${wider}` });
      } else setPaint({ ok: false, text: mask ? "The painted lines could not be matched from here. Drag two or three handles closer to their lines, then match again. Nothing was changed." : "The picture could not be read. Step one frame and try again." });
      onPitchMode?.("adjust");
    } else if (pitchMode === "mark" && pitchSetup) setPitchDraft(startReading(newId(), frame, pitchSetup));
    else if (pitchMode === "adjust") setPitchDraft(current => current ?? (reading ? asPinReading(reading) : null) ?? (pitchSetup ? startReading(newId(), frame, pitchSetup) : null));
    else if (pitchMode === "off") setPitchDraft(null);
    else if (pitchMode === "undo") {
      setPitchDraft(current => current ? removePin(current, (current.pins?.length ?? 0) - 1) : current);
      onPitchMode?.("adjust");
    } else if (pitchMode === "reset") {
      setPitchDraft(current => current && pitchSetup ? { ...startReading(current.id, current.frame, pitchSetup), wholeVideo: current.wholeVideo } : current);
      onPitchMode?.("adjust");
    } else if (pitchMode === "save") {
      if (pitchDraft && readingState(pitchDraft).ready) {
        const follow = scene.annotations.filter(a => !a.calibrationId && a.layer !== "screen" && isVisibleAt(a, frame)).map(a => a.id);
        store.apply(saveCalibration(pitchDraft, follow));
        onPitchError?.("");
        onPitchMode?.("off");
      } else { onPitchError?.("Drag at least two pitch lines of the outline onto the same lines in the picture, then Apply reading."); onPitchMode?.("adjust"); }
    }
  }, [pitchMode]);
  const draftState = readingState(pitchMode !== "off" ? pitchDraft : null);
  useEffect(() => { onPitchInfo?.(paint && pitchMode !== "off" ? { ...draftState, paint } : draftState); }, [draftState.pins, draftState.exact, draftState.ready, paint, pitchMode === "off"]);
  // Dragging the outline: a press on a marking pins that point of the pitch under the pointer; moving drops it on the picture.
  const pinGrab = useRef<number | null>(null);
  const [pinHeld, setPinHeld] = useState<number | null>(null);
  // A double-click removes a point only when both clicks were on a point that was already there and did not drag it.
  const pinPress = useRef<{ at: Point; existing: boolean } | null>(null);
  const releasePin = useCallback(() => {
    if (pinGrab.current != null) setPitchDraft(current => current ? settle(current) : current);
    pinGrab.current = null; setPinHeld(null);
  }, []);
  useEffect(() => {
    if (pitchMode === "off") return;
    window.addEventListener("mouseup", releasePin);
    return () => { window.removeEventListener("mouseup", releasePin); releasePin(); };
  }, [pitchMode === "off", releasePin]);
  const nearPin = (draft: PitchCalibration, p: Point) => {
    let found = -1, best = 16;
    (draft.pins ?? []).forEach((pin, i) => { const d = Math.hypot((pin.image.x - p.x) * W, (pin.image.y - p.y) * H); if (d < best) { best = d; found = i; } });
    return found;
  };
  const onPitchDown = (event: KonvaEventObject<MouseEvent>) => {
    event.cancelBubble = true;
    const p = norm();
    if (!p || !pitchDraft || event.evt.button !== 0) return;
    setPaint(null);
    const existing = nearPin(pitchDraft, p);
    pinPress.current = { at: p, existing: existing >= 0 };
    if (existing >= 0) { pinGrab.current = existing; setPinHeld(existing); return; }
    const view = pitchView(pitchDraft);
    const grabbed = view ? snapToMarkings(view, pitchDraft, p, 22 / Math.max(1, H)) : null;
    const next = grabbed ? addPin(pitchDraft, grabbed.pitch, p, grabbed) : null;
    if (!next) return;
    pinGrab.current = (next.pins?.length ?? 1) - 1;
    setPinHeld(pinGrab.current);
    setPitchDraft(next);
  };
  const onPitchMove = () => {
    const index = pinGrab.current, p = norm();
    if (index == null || !p) return;
    setPitchDraft(current => current ? dragPin(current, index, p) : current);
  };
  const onPitchRemove = (event: KonvaEventObject<MouseEvent>) => {
    event.cancelBubble = true;
    event.evt.preventDefault();
    const p = norm();
    const press = pinPress.current;
    if (event.type === "dblclick" && (!p || !press || !press.existing || Math.hypot((press.at.x - p.x) * W, (press.at.y - p.y) * H) > 4)) return;
    const index = p && pitchDraft ? nearPin(pitchDraft, p) : -1;
    if (index >= 0 && pitchDraft) { releasePin(); setPitchDraft(removePin(pitchDraft, index)); }
  };
  const shownPitch = pitchMode !== "off" ? pitchDraft : reading;
  const shownView = shownPitch ? pitchView(shownPitch) : null;

  // Player foreground slot: painted between ground and above-player layers.
  // A paused seek can finish before its picture is readable, so the cut-out also repaints when that picture arrives.
  const pausedPicture = useSyncExternalStore(engine.store.subscribe, () => engine.store.get().pictureRevision, () => 0);
  useEffect(() => {
    if (!foreground.available || W === 0) {
      setFgImage(null);
      return;
    }
    let cancelled = false;
    void foreground.foregroundAt(engine.frameClock(), { width: W, height: H }).then((img) => {
      if (cancelled) return;
      setFgImage(img);
      // The provider reuses one canvas, so the layer must be told its pixels changed.
      fgLayerRef.current?.batchDraw();
    });
    return () => {
      cancelled = true;
    };
  }, [foreground, foregroundRevision, engine, frame, pausedPicture, W, H]);

  // The viewer's clock: video time with the pause blocks inserted. Graphics appear, move and leave on it.
  const fps = video.frameRate > 0 ? video.frameRate : 30;
  const pauses = useMemo(() => pausesOf(scene), [scene.pauses]);
  const held = holdOn(useHold(hold), frame);
  const pauseHere = pauses.find((p) => p.frame === frame) ?? null;
  const exactFrame = Math.max(frame, Math.min(frame + 0.999, video.currentTime * fps));
  const videoClock = presentAt(pauses, fps, frame, held) + (exactFrame - frame) / fps;
  // A frozen-frame animation preview replaces the moment the graphics are drawn at; the picture and followed positions stay on this frame.
  const previewing = usePreview(motionPreview);
  const clock = previewing ? previewing.time : videoClock;
  // Each graphic on that clock, moved to where its key points put it at this moment.
  const visible = scene.annotations
    .map((a) => posed(presented(a, pauses, fps), exactFrame))
    .filter((a) => shownAt(a, clock, fps) && scene.layerVisibility[a.layer]);
  // Edit the resting geometry, not a temporary animated transform. Stop the preview before dragging/resizing.
  const animationEditing = !!previewing || video.playing;
  const selectedVisible = visible.filter((a) => selection.includes(a.id));

  // Attach the transformer to selected, unlocked box objects.
  useEffect(() => {
    const tr = trRef.current;
    const stage = stageRef.current;
    if (!tr || !stage) return;
    const nodes =
      tool === "select" && pitchMode === "off" && !animationEditing
        ? selectedVisible
            .filter((a): a is BoxAnnotation => "box" in a && !a.locked)
            .map((a) => nodeById(stage, a.id))
            .filter((n): n is Konva.Node => !!n)
        : [];
    tr.nodes(nodes);
    tr.getLayer()?.batchDraw();
  });

  const norm = (): Point | null => {
    const pos = stageRef.current?.getPointerPosition();
    if (!pos || W === 0) return null;
    return { x: pos.x / W, y: pos.y / H };
  };

  const finish = useCallback(
    (points: Point[]) => {
      setDraft(null);
      if (!largeEnough(tool, points)) return;
      const pts = tool === "pen" ? simplify(points, 1.5 / Math.max(W, 1)) : points;
      const count = store.get().scene.annotations.length;
      const drawn = createAnnotation(tool, pts, { style, frame, count, calibrationId: reading?.id });
      if (!drawn) return;
      const made = template && template.tool === tool ? applyLibraryItem(drawn, template, count) : drawn;
      // Drawn on a paused frame: it belongs to that pause, from the moment of the pause it was drawn at.
      const created = pauseHere ? ({ ...made, endFrame: frame, ...(held > 0.05 && held < pauseHere.seconds ? { startHold: Math.round(held * 10) / 10 } : {}) } as Annotation) : made;
      store.apply(add(created));
      store.select([created.id]);
      if (def.mode === "place") onToolChange("select");
    },
    [tool, style, frame, store, W, def.mode, onToolChange, reading?.id, pauseHere, held, template],
  );

  // Polygon: Enter finishes, Escape cancels any draft.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && pitchMode !== "off") {
        event.stopImmediatePropagation();
        onPitchMode?.("off");
        return;
      }
      if (event.key === "Escape" && draft) {
        event.stopImmediatePropagation();
        setDraft(null);
      }
      if (event.key === "Enter" && draft && def.mode === "polygon") finish(draft);
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [draft, def.mode, finish, pitchMode, onPitchMode]);

  useEffect(() => setDraft(null), [tool]);

  const onStageDown = (event: KonvaEventObject<MouseEvent | TouchEvent>) => {
    if ("button" in event.evt && event.evt.button !== 0) return;
    const p = norm();
    if (!p) return;
    if (pitchMode !== "off") return;
    if (tool === "select") {
      if (event.target === event.target.getStage()) store.select([]);
      return;
    }
    if (def.mode === "place") return finish([p]);
    if (def.mode === "polygon") {
      setDraft((d) => [...(d ?? []), p]);
      return;
    }
    setDraft([p, p]);
  };

  const dragEndpoint = (start: Point, end: Point, event: KonvaEventObject<MouseEvent | TouchEvent>) => {
    const shift = "shiftKey" in event.evt && event.evt.shiftKey;
    const circle = template?.tool === tool && template.constrainCircle;
    return def.mode === "box" && (shift || circle) ? squareEndpoint(start, end, W, H) : end;
  };

  const onStageMove = (event: KonvaEventObject<MouseEvent | TouchEvent>) => {
    const p = norm();
    if (!p) return;
    if (def.mode === "polygon") setCursor(p);
    if (!draft || def.mode === "polygon") return;
    if (def.mode === "freehand") setDraft((d) => (d ? [...d, p] : d));
    else setDraft((d) => (d ? [d[0]!, dragEndpoint(d[0]!, p, event)] : d));
  };

  const onStageUp = (event: KonvaEventObject<MouseEvent | TouchEvent>) => {
    if (draft && def.mode !== "polygon") {
      const end = norm();
      finish(def.mode === "box" && end ? [draft[0]!, dragEndpoint(draft[0]!, end, event)] : draft);
    }
  };

  // ---- object selection & dragging -------------------------------------
  const onObjectDown = (a: Annotation, event: KonvaEventObject<MouseEvent | TouchEvent>) => {
    if (tool !== "select") return;
    event.cancelBubble = true;
    if ("button" in event.evt && event.evt.button !== 0) return;
    const shift = "shiftKey" in event.evt && event.evt.shiftKey;
    // A grouped graphic brings its whole group; Alt picks the single graphic inside it.
    const alt = "altKey" in event.evt && event.evt.altKey;
    const own = alt ? [a.id] : expandGroups(scene, [a.id]);
    if (shift) store.select(selection.includes(a.id) ? selection.filter((id) => !own.includes(id)) : [...selection, ...own]);
    else if (!selection.includes(a.id) || alt) store.select(own);
  };

  const movingIds = (a: Annotation) =>
    (selection.includes(a.id) ? selection : [a.id]).filter((id) => {
      const found = scene.annotations.find((x) => x.id === id);
      return found && !found.locked;
    });

  const onDragStart = (a: Annotation) => {
    const stage = stageRef.current;
    if (!stage) return;
    store.begin();
    dragOrigins.current.clear();
    for (const id of movingIds(a)) {
      const node = nodeById(stage, id);
      if (node) dragOrigins.current.set(id, node.position());
    }
  };

  const onDragMove = (a: Annotation, event: KonvaEventObject<DragEvent>) => {
    const stage = stageRef.current;
    const origin = dragOrigins.current.get(a.id);
    if (!stage || !origin) return;
    const dx = event.target.x() - origin.x;
    const dy = event.target.y() - origin.y;
    for (const [id, o] of dragOrigins.current) {
      if (id === a.id) continue;
      nodeById(stage, id)?.position({ x: o.x + dx, y: o.y + dy });
    }
    const ids = [...dragOrigins.current.keys()];
    const linked = scene.annotations.some((x) => ids.includes(x.id) && (splitsAcrossPlayers(x) || (x.kind === "spotlight" && (x.style.dim ?? 0) > 0)));
    if (linked) setDragShift({ ids, dx: dx / W, dy: dy / H });
  };

  const onDragEnd = (a: Annotation, event: KonvaEventObject<DragEvent>) => {
    setDragShift(null);
    const stage = stageRef.current;
    const origin = dragOrigins.current.get(a.id);
    if (!stage || !origin) return store.end();
    const dx = (event.target.x() - origin.x) / W;
    const dy = (event.target.y() - origin.y) / H;
    const ids = [...dragOrigins.current.keys()];
    // Point shapes live in a group at 0,0: put the node back, geometry carries the move.
    for (const [id, o] of dragOrigins.current) nodeById(stage, id)?.position(o);
    // A followed graphic gets a key point at this moment instead of moving everywhere.
    store.preview(update(ids, (x) => {
      if (!x.track?.length || (dx === 0 && dy === 0)) return translate(x, dx, dy);
      const at = trackOffset(x.track, frame);
      return { ...x, track: withTrackKey(x.track, { frame, dx: at.dx + dx, dy: at.dy + dy }) } as Annotation;
    }));
    store.end();
    dragOrigins.current.clear();
  };

  const onTransformEnd = () => {
    const tr = trRef.current;
    if (!tr) return store.end();
    const patches = new Map<string, Konva.Node>();
    for (const node of tr.nodes()) patches.set(node.id(), node);
    store.preview(
      update([...patches.keys()], (a) => {
        const node = patches.get(a.id);
        if (!node || !("box" in a)) return a;
        const at = trackOffset(a.track, exactFrame);
        const box = {
          x: node.x() / W - at.dx,
          y: node.y() / H - at.dy,
          width: Math.max(0.005, a.box.width * node.scaleX()),
          height: Math.max(0.005, a.box.height * node.scaleY()),
          rotation: node.rotation(),
        };
        node.scale({ x: 1, y: 1 });
        return { ...a, box };
      }),
    );
    store.end();
  };

  // ---- point / control handles -----------------------------------------
  const single = selectedVisible.length === 1 ? selectedVisible[0]! : null;
  const editablePoints = single && tool === "select" && pitchMode === "off" && !animationEditing && !single.locked && "points" in single && single.kind !== "pen" ? single : null;

  const moveHandle = (id: string, index: number, event: KonvaEventObject<DragEvent>) => {
    const p = { x: event.target.x() / W, y: event.target.y() / H };
    store.preview(
      update([id], (a) => {
        if (!("points" in a)) return a;
        const at = trackOffset(a.track, exactFrame);
        const points = a.points.map((q, i) => (i === index ? { x: p.x - at.dx, y: p.y - at.dy } : q));
        return { ...a, points } as Annotation;
      }),
    );
  };

  const draftMade =
    draft && tool !== "select"
      ? createAnnotation(tool, def.mode === "polygon" && cursor ? [...draft, cursor] : draft, { style, frame, count: 0, calibrationId: reading?.id })
      : null;
  // The draft already shows the library entry's look; its animation starts once it is drawn.
  const draftAnnotation = draftMade && template && template.tool === tool ? ({ ...draftMade, style: { ...draftMade.style, ...template.style } } as Annotation) : draftMade;

  return (
    <Stage
      ref={stageRef}
      width={W}
      height={H}
      className={`editor-stage tool-${tool} ${pitchMode === "mark" ? "pitch-mark" : ""}`}
      onContextMenu={(e) => {
        e.evt.preventDefault(); e.evt.stopPropagation(); e.cancelBubble = true;
        let node: Konva.Node | null = e.target;
        let id: string | null = null;
        while (node) { if (scene.annotations.some(a => a.id === node!.id())) { id = node.id(); break; } node = node.getParent(); }
        if (id) store.select([id]);
        onContext?.(id, e.evt.clientX, e.evt.clientY);
      }}
      onMouseDown={onStageDown}
      onTouchStart={onStageDown}
      onMouseMove={onStageMove}
      onTouchMove={onStageMove}
      onMouseUp={onStageUp}
      onTouchEnd={onStageUp}
      onDblClick={() => {
        if (!draft || def.mode !== "polygon") return;
        // Two quick clicks on different players are two points, not a finish.
        const last = draft[draft.length - 1], before = draft[draft.length - 2];
        if (!last || !before || Math.hypot((last.x - before.x) * W, (last.y - before.y) * H) > 8) return;
        finish(draft.slice(0, -1).length >= minimumPoints(tool) ? draft.slice(0, -1) : draft);
      }}
    >
      {LAYERS.flatMap((layer) => {
        const shifted = <T extends Annotation>(a: T): T => (dragShift?.ids.includes(a.id) ? (translate(a, dragShift.dx, dragShift.dy) as T) : a);
        // Graphics with animation data take their pose from the motion engine; older graphics keep their timed entrance.
        const poseOf = (a: Annotation) => !animationEditing && selection.includes(a.id) ? null : poseAt(a, clock, fps);
        const phaseOf = (a: Annotation) => { const pose = poseOf(a); return pose ? pose.progress * (pose.visible ? 1 : 0) : !animationEditing && selection.includes(a.id) ? 1 : entrancePhase(a, clock, fps); };
        // The ground layer sits under the players; raised parts and the stage darkening are painted over them.
        const items = layer === "ground" ? groundItems(visible) : topItems(visible).filter((item) => (item.part === "upper" ? layer === "above" : item.a.layer === layer));
        const dims = layer === "above" ? dimSources(visible).map((a) => ({ a: shifted(a), phase: phaseOf(a) * (poseOf(a)?.opacity ?? 1), pose: poseOf(a), view: viewFor(a, views) })) : [];
        const layerNode = (
          <Layer key={layer} name={layer} listening={tool === "select" && pitchMode === "off"}>
            {dims.length > 0 && <StageDim sources={dims} W={W} H={H} />}
            {items
              .map(({ a, part }) => part === "upper" ? (
                <AnnotationNode key={`${a.id}:upper`} a={shifted(a)} part="upper" W={W} H={H} selected={selection.includes(a.id)} view={viewFor(a, views)} phase={phaseOf(a)} pose={poseOf(a)} time={clock} draggable={false} />
              ) : (
                <AnnotationNode
                  key={a.id}
                  a={a}
                  part={part}
                  W={W}
                  H={H}
                  selected={selection.includes(a.id)}
                  view={viewFor(a, views)}
                  phase={phaseOf(a)}
                  pose={poseOf(a)}
                  time={clock}
                  draggable={tool === "select" && !a.locked && !animationEditing}
                  onDown={(e) => onObjectDown(a, e)}
                  onDragStart={() => onDragStart(a)}
                  onDragMove={(e) => onDragMove(a, e)}
                  onDragEnd={(e) => onDragEnd(a, e)}
                  onDblClick={() => ("text" in a ? onEditText() : undefined)}
                />
              ))}
          </Layer>
        );
        if (layer !== "ground") return [layerNode];
        return [
          layerNode,
          <Layer key="player_foreground" name="player_foreground" listening={false} ref={fgLayerRef}>
            {fgImage && <KImage image={fgImage as HTMLCanvasElement} width={W} height={H} />}
          </Layer>,
        ];
      })}

      <Layer name="ui">
        {shownPitch && shownView && (showPitchGrid || pitchMode !== "off") && gridLines(shownView, shownPitch).map((line, i) => (
          <Line key={`grid-${i}`} points={line.flatMap((p) => [p.x * W, p.y * H])} stroke="#22d3ee" strokeWidth={pitchMode !== "off" ? 2 : 1.5} opacity={pitchMode !== "off" ? 0.95 : 0.8} listening={false} />
        ))}
        {pitchDraft && pitchMode !== "off" && <>
          <Rect name="pitch-outline" x={0} y={0} width={W} height={H} fill="rgba(0,0,0,0.001)" onMouseDown={onPitchDown} onMouseMove={onPitchMove} onMouseUp={releasePin} onDblClick={onPitchRemove} onContextMenu={onPitchRemove} />
          {shownView && outlineHandles(pitchDraft.pitchLength, pitchDraft.pitchWidth).map((spot, i) => {
            const seen = pitchToImage(shownView, spot);
            return seen && seen.x > -0.02 && seen.x < 1.02 && seen.y > -0.02 && seen.y < 1.02 ? <Rect key={`handle-${i}`} x={seen.x * W - 4} y={seen.y * H - 4} width={8} height={8} cornerRadius={2} fill="#07151c" stroke="#67e8f9" strokeWidth={1.5} listening={false} /> : null;
          })}
          {(pitchDraft.pins ?? []).map((pin, i) => {
            const seen = shownView && !pin.line ? pitchToImage(shownView, pin.pitch) : null;
            return <Group key={`pin-${i}`} listening={false}>
              {seen && <Circle x={seen.x * W} y={seen.y * H} radius={4} fill="#22d3ee" />}
              <Circle x={pin.image.x * W} y={pin.image.y * H} radius={pinHeld === i ? 11 : 8} fill="rgba(7,21,28,0.55)" stroke={pinHeld === i ? "#fbbf24" : "#ffffff"} strokeWidth={2} />
              <Circle x={pin.image.x * W} y={pin.image.y * H} radius={2} fill={pinHeld === i ? "#fbbf24" : "#ffffff"} />
            </Group>;
          })}
          <Group listening={false}><Rect x={W*0.04} y={8} width={W*0.92} height={34} cornerRadius={6} fill="rgba(5,9,12,0.92)" />
            <Text x={W*0.04} y={8} width={W*0.92} height={34} text={draftState.exact ? `Pitch read exactly from ${draftState.pins} points · check every blue line, then Apply reading` : draftState.pins >= 4 ? "Not exact yet · drag one more square handle that is not on the same line as the others" : draftState.pins ? `${draftState.pins} point${draftState.pins === 1 ? "" : "s"} · drag another square handle or line onto the picture` : "Drag a square handle of the blue outline onto the same spot in the picture · lines can be dragged too"} fontSize={12} fill={draftState.exact ? "#86efac" : "#a5f3fc"} align="center" verticalAlign="middle" />
          </Group>
        </>}
        {draftAnnotation && (
          <Group opacity={0.8} listening={false}>
            <AnnotationNode a={draftAnnotation} W={W} H={H} selected={false} draggable={false} view={viewFor(draftAnnotation, views)} />
          </Group>
        )}
        {def.mode === "polygon" &&
          draft?.map((p, i) => <Circle key={i} x={p.x * W} y={p.y * H} radius={4} fill={HANDLE} listening={false} />)}

        {selectedVisible
          .filter((a) => a.locked)
          .map((a) => (
            <LockBadge key={a.id} a={a} W={W} H={H} />
          ))}

        {editablePoints && editablePoints.kind === "curved_arrow" && (
          <>
            <Line
              points={[editablePoints.points[0].x * W, editablePoints.points[0].y * H, editablePoints.points[1].x * W, editablePoints.points[1].y * H]}
              stroke={HANDLE}
              strokeWidth={1}
              dash={[4, 4]}
              listening={false}
            />
            <Line
              points={[editablePoints.points[2].x * W, editablePoints.points[2].y * H, editablePoints.points[3].x * W, editablePoints.points[3].y * H]}
              stroke={HANDLE}
              strokeWidth={1}
              dash={[4, 4]}
              listening={false}
            />
          </>
        )}
        {editablePoints?.points.map((p, i) => {
          const control = editablePoints.kind === "curved_arrow" && (i === 1 || i === 2);
          return (
            <Circle
              key={`${editablePoints.id}-${i}`}
              name="handle"
              x={p.x * W}
              y={p.y * H}
              radius={control ? 6 : 7}
              fill={control ? HANDLE : "#ffffff"}
              stroke={control ? "#ffffff" : HANDLE}
              strokeWidth={2}
              hitStrokeWidth={14}
              draggable
              onMouseDown={(e) => (e.cancelBubble = true)}
              onDragStart={() => store.begin()}
              onDragMove={(e) => moveHandle(editablePoints.id, i, e)}
              onDragEnd={() => store.end()}
              onMouseEnter={(e) => (e.target.getStage()!.container().style.cursor = "grab")}
              onMouseLeave={(e) => (e.target.getStage()!.container().style.cursor = "")}
            />
          );
        })}

        <Transformer
          ref={trRef}
          rotateEnabled
          keepRatio={false}
          ignoreStroke
          anchorSize={9}
          anchorStroke={HANDLE}
          anchorFill="#ffffff"
          borderStroke={HANDLE}
          rotationSnaps={[0, 45, 90, 135, 180, 225, 270, 315]}
          rotationSnapTolerance={4}
          onTransformStart={() => store.begin()}
          onTransformEnd={onTransformEnd}
          boundBoxFunc={(oldBox, box) => (Math.abs(box.width) < 6 || Math.abs(box.height) < 6 ? oldBox : box)}
        />
      </Layer>
    </Stage>
  );
}

const hatches = new Map<string, HTMLCanvasElement>();
export const HATCH_SIZE = 18;
/** Fine diagonal lines of light that drift across a marked area; one tile repeats without a seam. */
function hatch(color: string): HTMLCanvasElement | undefined {
  if (typeof document === "undefined") return undefined;
  const known = hatches.get(color);
  if (known) return known;
  const tile = document.createElement("canvas");
  tile.width = HATCH_SIZE; tile.height = HATCH_SIZE;
  const c = tile.getContext("2d");
  if (c) {
    c.strokeStyle = color; c.lineWidth = 2.2; c.lineCap = "square";
    for (const shift of [-HATCH_SIZE, 0, HATCH_SIZE]) { c.beginPath(); c.moveTo(shift, HATCH_SIZE); c.lineTo(shift + HATCH_SIZE, 0); c.stroke(); }
  }
  hatches.set(color, tile);
  return tile;
}

function LockBadge({ a, W, H }: { a: Annotation; W: number; H: number }) {
  const p = "box" in a ? { x: a.box.x, y: a.box.y } : a.points[0]!;
  return (
    <Group x={p.x * W} y={p.y * H - 18} listening={false}>
      <Rect width={46} height={15} cornerRadius={3} fill="rgba(5,9,12,0.85)" stroke={HANDLE} strokeWidth={1} />
      <Text text="Locked" fontSize={10} fill={HANDLE} width={46} height={15} align="center" verticalAlign="middle" />
    </Group>
  );
}

interface NodeProps {
  a: Annotation;
  W: number;
  H: number;
  selected: boolean;
  draggable: boolean;
  phase?: number;
  time?: number;
  /** Pose from the motion engine at this moment; absent for graphics without animation data. */
  pose?: MotionPose | null;
  /** Which part to paint when the graphic is split under and over the players. */
  part?: RenderPart;
  /** Pitch reading this object follows (perspective and metres). */
  view?: PitchView | null;
  onDown?: (e: KonvaEventObject<MouseEvent | TouchEvent>) => void;
  onDragStart?: () => void;
  onDragMove?: (e: KonvaEventObject<DragEvent>) => void;
  onDragEnd?: (e: KonvaEventObject<DragEvent>) => void;
  onDblClick?: () => void;
}

/**
 * One independent, editable annotation object. With a pose, the same object is
 * drawn inside a transform around its own centre (move, scale, turn, fade) and
 * with the pose's stroke, fill and colour — the object's saved geometry is never changed.
 */
export function AnnotationNode(props: NodeProps) {
  const { pose, a, W, H } = props;
  if (!pose) return <AnnotationBody {...props} />;
  if (!pose.visible) return null;
  return (
    <Group {...poseTransform(a, pose, W, H)} opacity={pose.opacity}>
      <AnnotationBody {...props} a={withPoseStyle(a, pose)} phase={pose.progress} exact />
    </Group>
  );
}

function AnnotationBody({ a, W, H, selected, draggable, onDown, onDragStart, onDragMove, onDragEnd, onDblClick, phase = 1, time, view = null, part = "all", exact = false }: NodeProps & { exact?: boolean }) {
  if (exact && phase <= 0) return null;
  // Widths are authored on a fixed 1280-wide reference picture, not in the current window's pixels.
  const factor = W / 1280;
  a = { ...a, style: { ...a.style, strokeWidth: a.style.strokeWidth * factor, ...(a.style.headSize == null ? {} : { headSize: a.style.headSize * factor }), ...(a.style.shadowBlur == null ? {} : { shadowBlur: a.style.shadowBlur * factor }) } } as Annotation;
  const s = a.style;
  const sw = s.strokeWidth;
  const dash = dashArray(s.dash, sw);
  const live = loopPhase(a, time);
  const dashOffset = live == null ? 0 : -live * sw * (s.dash === "dashed" ? 6 : 2.2);
  const glow = selected ? { shadowColor: HANDLE, shadowBlur: 10, shadowOpacity: 0.9 } : { shadowColor: "#000000", shadowBlur: s.shadowBlur ?? 0, shadowOpacity: s.shadowOpacity ?? 0, shadowOffsetX: s.shadowX ?? 0, shadowOffsetY: s.shadowY ?? 4 };
  const hit = Math.max(16, sw + 12);
  // The motion engine has already eased its drawing progress; the legacy entrance eases here.
  const reach = exact ? Math.max(0.001, phase) : Math.max(0.04, easeOut(phase));
  const drawsOn = a.kind === "arrow" || a.kind === "line" || a.kind === "curved_arrow";
  // Dark edge under light lines so they read on bright grass.
  const under = { stroke: "rgba(5,9,12,0.5)", strokeWidth: sw + 3, lineCap: "round" as const, lineJoin: "round" as const, listening: false };
  const zoneGlow = selected ? glow : { shadowColor: s.stroke, shadowBlur: 10, shadowOpacity: 0.6 };
  const sheen = live == null ? null : { fillPatternImage: hatch(rgba(s.stroke, 0.5)) as unknown as HTMLImageElement, fillPatternRepeat: "repeat" as const, fillPatternOffset: { x: live * HATCH_SIZE, y: 0 }, opacity: 0.55, listening: false };
  const common = {
    id: a.id,
    opacity: exact ? s.opacity : s.opacity * (isBroadcastKind(a.kind) || drawsOn ? Math.min(1, phase * 3) : phase),
    draggable,
    onMouseDown: onDown,
    onTouchStart: onDown,
    onDragStart,
    onDragMove,
    onDragEnd,
    onDblClick,
    onDblTap: onDblClick,
  };
  const px = (p: Point) => [p.x * W, p.y * H];

  if (isBroadcastKind(a.kind)) {
    const position = "box" in a ? { x: a.box.x * W, y: a.box.y * H, rotation: a.box.rotation } : {};
    // Raised twin of a split graphic: painted over the players, never grabbed itself.
    if (part === "upper") return (
      <Group {...position} opacity={s.opacity} listening={false}>
        <BroadcastShape a={a} W={W} H={H} selected={selected} phase={phase} time={time} view={view} part="upper" exact={exact} />
      </Group>
    );
    return (
      <Group {...common} {...position} opacity={s.opacity * (exact || hasOwnMotion(a.kind) ? 1 : phase)}>
        <BroadcastShape a={a} W={W} H={H} selected={selected} phase={phase} time={time} view={view} part={part} exact={exact} />
      </Group>
    );
  }

  if (a.kind === "curved_arrow") {
    const [p0, c1, c2, p1] = a.points;
    const scaled = (p: Point) => ({ x: p.x * W, y: p.y * H });
    // The curve draws itself from its start.
    const steps = 36;
    const path = Array.from({ length: steps + 1 }, (_, i) => scaled(cubicAt(p0, c1, c2, p1, (i / steps) * reach)));
    const flat = path.flatMap((p) => [p.x, p.y]);
    const tip = path[steps]!;
    const nearTip = path[steps - 2]!;
    const nearStart = scaled(cubicAt(p0, c1, c2, p1, 0.04));
    const head = s.headSize ?? sw * 3.6;
    const traveller = live == null || phase < 1 ? null : scaled(cubicAt(p0,c1,c2,p1,live));
    return (
      <Group {...common}>
        <Line points={flat} {...under} />
        <Line points={flat} stroke={s.stroke} strokeWidth={sw} dash={dash} dashOffset={dashOffset} lineCap="round" lineJoin="round" hitStrokeWidth={hit} {...glow} />
        {s.arrowHeads !== "none" && <Line points={arrowHead(nearTip, tip, head, head)} closed fill={s.stroke} stroke="rgba(5,9,12,0.5)" strokeWidth={1} lineJoin="round" {...glow} />}
        {s.arrowHeads === "both" && <Line points={arrowHead(nearStart, scaled(p0), head, head)} closed fill={s.stroke} />}
        {traveller && <Ellipse x={traveller.x} y={traveller.y} radiusX={Math.max(2.5,sw*0.7)} radiusY={Math.max(2.5,sw*0.7)} fill="#fff" opacity={Math.sin(Math.PI*(live??0))} shadowColor={s.stroke} shadowBlur={10} shadowOpacity={0.9} listening={false} />}
      </Group>
    );
  }

  if (a.kind === "arrow" || a.kind === "line") {
    const p0 = a.points[0]!, far = a.points[a.points.length-1]!;
    const p1 = { x: p0.x + (far.x - p0.x) * reach, y: p0.y + (far.y - p0.y) * reach };
    const line = [...px(p0), ...px(p1)];
    const head = s.arrowHeads === "none" ? 0 : s.headSize ?? sw * 3.6;
    return (
      <Group {...common}>
        <Arrow points={line} {...under} fill="rgba(5,9,12,0.5)" pointerLength={head} pointerWidth={head} pointerAtEnding={s.arrowHeads !== "none"} pointerAtBeginning={s.arrowHeads === "both"} />
        <Arrow
          points={line}
          stroke={s.stroke}
          fill={s.stroke}
          strokeWidth={sw}
          dash={dash}
          dashOffset={dashOffset}
          lineCap="round"
          pointerLength={head}
          pointerWidth={head}
          pointerAtEnding={s.arrowHeads !== "none"}
          pointerAtBeginning={s.arrowHeads === "both"}
          hitStrokeWidth={hit}
          {...glow}
        />
        {live != null && phase >= 1 && s.dash === "solid" && <Ellipse x={(p0.x+(p1.x-p0.x)*live)*W} y={(p0.y+(p1.y-p0.y)*live)*H} radiusX={Math.max(2.5,sw*0.7)} radiusY={Math.max(2.5,sw*0.7)} fill="#fff" opacity={Math.sin(Math.PI*live)} shadowColor={s.stroke} shadowBlur={10} shadowOpacity={0.9} listening={false} />}
      </Group>
    );
  }

  if (a.kind === "pen" || a.kind === "polygon") {
    return (
      <Group {...common}>
        <Line
          points={(a.kind === "pen" && exact && phase < 1 ? partialPath(a.points, phase) : a.points).flatMap(px)}
          stroke={s.stroke}
          strokeWidth={sw}
          dash={dash}
          dashOffset={dashOffset}
          tension={a.kind === "pen" ? 0.35 : 0}
          lineCap="round"
          lineJoin="round"
          closed={a.kind === "polygon" || a.closed === true}
          fill={a.kind === "polygon" || a.closed ? rgba(s.stroke, s.fillOpacity) : undefined}
          hitStrokeWidth={hit}
          {...(a.kind === "polygon" ? zoneGlow : glow)}
        />
        {a.kind === "polygon" && sheen && <Line points={a.points.flatMap(px)} closed {...sheen} />}
      </Group>
    );
  }

  if (a.kind === "measurement") {
    const [p0, p1] = [a.points[0]!, a.points[a.points.length - 1]!];
    const x0 = p0.x * W, y0 = p0.y * H, x1 = p1.x * W, y1 = p1.y * H;
    const angle = Math.atan2(y1 - y0, x1 - x0);
    const tx = Math.sin(angle) * (sw * 2.5);
    const ty = -Math.cos(angle) * (sw * 2.5);
    // A typed label wins; otherwise the distance measured on the read pitch (at ground level).
    const metres = view ? measuredBetween(view, p0, p1) : null;
    const label = ("text" in a ? a.text ?? "" : "").trim() || (metres != null ? formatMetres(metres) : "");
    const plate = Math.max(40, label.length * 8 + 16);
    const mx = (x0 + x1) / 2;
    const my = (y0 + y1) / 2;
    return (
      <Group {...common}>
        <Line points={[x0, y0, x1, y1]} stroke={s.stroke} strokeWidth={sw} dash={dash} hitStrokeWidth={hit} {...glow} />
        <Line points={[x0 - tx, y0 - ty, x0 + tx, y0 + ty]} stroke={s.stroke} strokeWidth={sw} />
        <Line points={[x1 - tx, y1 - ty, x1 + tx, y1 + ty]} stroke={s.stroke} strokeWidth={sw} />
        {label && (
          <Group x={mx} y={my}>
            <Rect x={-plate / 2} y={-11} width={plate} height={22} cornerRadius={11} fill="rgba(5,9,12,0.92)" stroke={s.stroke} strokeWidth={1} />
            <Text x={-plate / 2} y={-11} width={plate} height={22} text={label} fontSize={12} fontStyle="bold" fill="#ffffff" align="center" verticalAlign="middle" />
          </Group>
        )}
      </Group>
    );
  }

  // Box objects: a rotated group positioned at the box corner; the transformer edits it.
  if (!("box" in a)) return null;
  const w = a.box.width * W;
  const h = a.box.height * H;
  const boxProps = { ...common, x: a.box.x * W, y: a.box.y * H, rotation: a.box.rotation };

  // On a read pitch, ground rectangles and ellipses lie on the grass, lined up with the pitch lines.
  if (view && a.layer === "ground" && (a.kind === "rectangle" || a.kind === "ellipse")) {
    const from = { x: a.box.x, y: a.box.y }, to = { x: a.box.x + a.box.width, y: a.box.y + a.box.height };
    const outline = a.kind === "rectangle" ? groundRectangle(view, from, to)?.corners : groundEllipse(view, from, to);
    if (outline) {
      return (
        <Group {...boxProps} rotation={0}>
          <Line points={outline.flatMap((p) => [(p.x - a.box.x) * W, (p.y - a.box.y) * H])} closed stroke={s.stroke} strokeWidth={sw} dash={dash} lineJoin="round" fill={rgba(s.stroke, s.fillOpacity)} strokeScaleEnabled={false} hitStrokeWidth={hit} {...zoneGlow} />
          {sheen && <Line points={outline.flatMap((p) => [(p.x - a.box.x) * W, (p.y - a.box.y) * H])} closed {...sheen} />}
        </Group>
      );
    }
  }

  if (a.kind === "rectangle") {
    return (
      <Group {...boxProps}>
        <Rect width={w} height={h} stroke={s.stroke} strokeWidth={sw} dash={dash} fill={rgba(s.stroke, s.fillOpacity)} cornerRadius={2} strokeScaleEnabled={false} {...zoneGlow} />
        {sheen && <Rect width={w} height={h} {...sheen} />}
      </Group>
    );
  }
  if (a.kind === "ellipse") {
    return (
      <Group {...boxProps}>
        <Ellipse x={w / 2} y={h / 2} radiusX={w / 2} radiusY={h / 2} stroke={s.stroke} strokeWidth={sw} dash={dash} fill={rgba(s.stroke, s.fillOpacity)} strokeScaleEnabled={false} {...zoneGlow} />
        {sheen && <Ellipse x={w / 2} y={h / 2} radiusX={w / 2} radiusY={h / 2} {...sheen} />}
      </Group>
    );
  }
  if (a.kind === "label") {
    return (
      <Group {...boxProps}>
        <Rect width={w} height={h} cornerRadius={Math.min(h, w) * 0.3} fill={rgba(s.stroke, s.fillOpacity)} stroke={s.stroke} strokeWidth={1} {...glow} />
        <Text
          width={w}
          height={h}
          padding={4}
          text={a.text ?? ""}
          fontSize={Math.max(9, h * 0.5)}
          fontStyle="bold"
          fill={isLight(s.stroke) && s.fillOpacity > 0.5 ? "#0a0f14" : "#ffffff"}
          align="center"
          verticalAlign="middle"
          wrap="none"
          ellipsis
        />
      </Group>
    );
  }
  // text
  return (
    <Group {...boxProps}>
      <Rect width={w} height={h} fill="rgba(0,0,0,0.001)" stroke={selected ? HANDLE : undefined} strokeWidth={1} dash={[3, 3]} />
      <Text
        width={w}
        height={h}
        text={a.text ?? ""}
        fontSize={Math.max(9, h * 0.75)}
        fontStyle="bold"
        fill={s.stroke}
        stroke="#05090c"
        strokeWidth={Math.max(2, h * 0.11)}
        fillAfterStrokeEnabled
        lineJoin="round"
        verticalAlign="middle"
        shadowColor="#000"
        shadowBlur={6}
        shadowOpacity={0.6}
        shadowOffsetY={2}
        wrap="none"
      />
    </Group>
  );
}
