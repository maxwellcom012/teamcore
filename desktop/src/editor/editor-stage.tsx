import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type RefObject } from "react";
import { Arrow, Circle, Ellipse, Group, Image as KImage, Layer, Line, Path, Rect, Stage, Text, Transformer } from "react-konva";
import type Konva from "konva";
import type { KonvaEventObject } from "konva/lib/Node";
import {
  isVisibleAt,
  type Annotation,
  type AnnotationLayer,
  type AnnotationStyle,
  type BoxAnnotation,
  type PlayerForegroundProvider,
  type Point,
} from "../core/contracts/telestration-engine";
import type { VideoEngine } from "../core/contracts";
import { useVideoState } from "../ui/player";
import { add, translate, update, type EditorStore } from "./document";
import { arrowHead, cubicAt, dashArray, simplify } from "./geometry";
import { createAnnotation, largeEnough, minimumPoints, TOOLS, type ToolId } from "./tools";
import { BroadcastShape, isBroadcastKind } from "./broadcast-shapes";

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

const LAYERS: readonly AnnotationLayer[] = ["ground", "above", "screen"];
const HANDLE = "#38bdf8";

interface Props {
  store: EditorStore;
  engine: VideoEngine;
  width: number;
  height: number;
  tool: ToolId;
  onToolChange: (tool: ToolId) => void;
  style: AnnotationStyle;
  foreground: PlayerForegroundProvider;
  stageRef: RefObject<Konva.Stage | null>;
  onEditText: () => void;
}

export function EditorStage({ store, engine, width, height, tool, onToolChange, style, foreground, stageRef, onEditText }: Props) {
  const video = useVideoState(engine.store);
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

  // Player foreground slot: painted between ground and above-player layers.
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
  }, [foreground, engine, frame, W, H]);

  const visible = scene.annotations.filter((a) => isVisibleAt(a, frame) && scene.layerVisibility[a.layer]);
  const selectedVisible = visible.filter((a) => selection.includes(a.id));

  // Attach the transformer to selected, unlocked box objects.
  useEffect(() => {
    const tr = trRef.current;
    const stage = stageRef.current;
    if (!tr || !stage) return;
    const nodes =
      tool === "select"
        ? selectedVisible
            .filter((a): a is BoxAnnotation => "box" in a && !a.locked)
            .map((a) => stage.findOne(`#${CSS.escape(a.id)}`))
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
      const created = createAnnotation(tool, pts, { style, frame, count: store.get().scene.annotations.length });
      if (!created) return;
      store.apply(add(created));
      store.select([created.id]);
      if (def.mode === "place") onToolChange("select");
    },
    [tool, style, frame, store, W, def.mode, onToolChange],
  );

  // Polygon: Enter finishes, Escape cancels any draft.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && draft) {
        event.stopImmediatePropagation();
        setDraft(null);
      }
      if (event.key === "Enter" && draft && def.mode === "polygon") finish(draft);
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [draft, def.mode, finish]);

  useEffect(() => setDraft(null), [tool]);

  const onStageDown = (event: KonvaEventObject<MouseEvent | TouchEvent>) => {
    const p = norm();
    if (!p) return;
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

  const onStageMove = () => {
    const p = norm();
    if (!p) return;
    if (def.mode === "polygon") setCursor(p);
    if (!draft || def.mode === "polygon") return;
    if (def.mode === "freehand") setDraft((d) => (d ? [...d, p] : d));
    else setDraft((d) => (d ? [d[0]!, p] : d));
  };

  const onStageUp = () => {
    if (draft && def.mode !== "polygon") finish(draft);
  };

  // ---- object selection & dragging -------------------------------------
  const onObjectDown = (a: Annotation, event: KonvaEventObject<MouseEvent | TouchEvent>) => {
    if (tool !== "select") return;
    event.cancelBubble = true;
    const shift = "shiftKey" in event.evt && event.evt.shiftKey;
    if (shift) store.select(selection.includes(a.id) ? selection.filter((id) => id !== a.id) : [...selection, a.id]);
    else if (!selection.includes(a.id)) store.select([a.id]);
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
      const node = stage.findOne(`#${CSS.escape(id)}`);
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
      stage.findOne(`#${CSS.escape(id)}`)?.position({ x: o.x + dx, y: o.y + dy });
    }
  };

  const onDragEnd = (a: Annotation, event: KonvaEventObject<DragEvent>) => {
    const stage = stageRef.current;
    const origin = dragOrigins.current.get(a.id);
    if (!stage || !origin) return store.end();
    const dx = (event.target.x() - origin.x) / W;
    const dy = (event.target.y() - origin.y) / H;
    const ids = [...dragOrigins.current.keys()];
    // Point shapes live in a group at 0,0: put the node back, geometry carries the move.
    for (const [id, o] of dragOrigins.current) stage.findOne(`#${CSS.escape(id)}`)?.position(o);
    store.preview(update(ids, (x) => translate(x, dx, dy)));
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
        const box = {
          x: node.x() / W,
          y: node.y() / H,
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
  const editablePoints = single && tool === "select" && !single.locked && "points" in single && single.kind !== "pen" ? single : null;

  const moveHandle = (id: string, index: number, event: KonvaEventObject<DragEvent>) => {
    const p = { x: event.target.x() / W, y: event.target.y() / H };
    store.preview(
      update([id], (a) => {
        if (!("points" in a)) return a;
        const points = a.points.map((q, i) => (i === index ? p : q));
        return { ...a, points } as Annotation;
      }),
    );
  };

  const draftAnnotation =
    draft && tool !== "select"
      ? createAnnotation(tool, def.mode === "polygon" && cursor ? [...draft, cursor] : draft, { style, frame, count: 0 })
      : null;

  return (
    <Stage
      ref={stageRef}
      width={W}
      height={H}
      className={`editor-stage tool-${tool}`}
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
        const layerNode = (
          <Layer key={layer} name={layer} listening={tool === "select"}>
            {visible
              .filter((a) => a.layer === layer)
              .map((a) => (
                <AnnotationNode
                  key={a.id}
                  a={a}
                  W={W}
                  H={H}
                  videoWidth={video.width}
                  videoHeight={video.height}
                  selected={selection.includes(a.id)}
                  draggable={tool === "select" && !a.locked}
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
        {draftAnnotation && (
          <Group opacity={0.8} listening={false}>
            <AnnotationNode a={draftAnnotation} W={W} H={H} videoWidth={video.width} videoHeight={video.height} selected={false} draggable={false} />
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
  videoWidth: number;
  videoHeight: number;
  selected: boolean;
  draggable: boolean;
  onDown?: (e: KonvaEventObject<MouseEvent | TouchEvent>) => void;
  onDragStart?: () => void;
  onDragMove?: (e: KonvaEventObject<DragEvent>) => void;
  onDragEnd?: (e: KonvaEventObject<DragEvent>) => void;
  onDblClick?: () => void;
}

/** One independent, editable annotation object. */
export function AnnotationNode({ a, W, H, selected, draggable, onDown, onDragStart, onDragMove, onDragEnd, onDblClick }: NodeProps) {
  const s = a.style;
  const sw = s.strokeWidth;
  const dash = dashArray(s.dash, sw);
  const glow = selected ? { shadowColor: HANDLE, shadowBlur: 10, shadowOpacity: 0.9 } : {};
  const hit = Math.max(16, sw + 12);
  const common = {
    id: a.id,
    opacity: s.opacity,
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
    return (
      <Group {...common} {...position}>
        <BroadcastShape a={a} W={W} H={H} selected={selected} />
      </Group>
    );
  }

  if (a.kind === "curved_arrow") {
    const [p0, c1, c2, p1] = a.points;
    const scaled = (p: Point) => ({ x: p.x * W, y: p.y * H });
    const tip = scaled(p1);
    const nearTip = scaled(cubicAt(p0, c1, c2, p1, 0.96));
    const nearStart = scaled(cubicAt(p0, c1, c2, p1, 0.04));
    const head = sw * 3.2;
    return (
      <Group {...common}>
        <Path
          data={`M ${p0.x * W} ${p0.y * H} C ${c1.x * W} ${c1.y * H} ${c2.x * W} ${c2.y * H} ${p1.x * W} ${p1.y * H}`}
          stroke={s.stroke}
          strokeWidth={sw}
          dash={dash}
          lineCap="round"
          hitStrokeWidth={hit}
          {...glow}
        />
        {s.arrowHeads !== "none" && <Line points={arrowHead(nearTip, tip, head, head)} closed fill={s.stroke} {...glow} />}
        {s.arrowHeads === "both" && <Line points={arrowHead(nearStart, scaled(p0), head, head)} closed fill={s.stroke} />}
      </Group>
    );
  }

  if (a.kind === "arrow" || a.kind === "line") {
    return (
      <Group {...common}>
        <Arrow
          points={[...px(a.points[0]!), ...px(a.points[a.points.length - 1]!)]}
          stroke={s.stroke}
          fill={s.stroke}
          strokeWidth={sw}
          dash={dash}
          lineCap="round"
          pointerLength={s.arrowHeads === "none" ? 0 : sw * 3.2}
          pointerWidth={s.arrowHeads === "none" ? 0 : sw * 3.2}
          pointerAtEnding={s.arrowHeads !== "none"}
          pointerAtBeginning={s.arrowHeads === "both"}
          hitStrokeWidth={hit}
          {...glow}
        />
      </Group>
    );
  }

  if (a.kind === "pen" || a.kind === "polygon") {
    return (
      <Group {...common}>
        <Line
          points={a.points.flatMap(px)}
          stroke={s.stroke}
          strokeWidth={sw}
          dash={dash}
          tension={a.kind === "pen" ? 0.35 : 0}
          lineCap="round"
          lineJoin="round"
          closed={a.kind === "polygon"}
          fill={a.kind === "polygon" ? rgba(s.stroke, s.fillOpacity) : undefined}
          hitStrokeWidth={hit}
          {...glow}
        />
      </Group>
    );
  }

  if (a.kind === "formation") {
    // Players of one unit linked by a glowing line, each standing on a flat ground ring.
    const ring = Math.max(10, sw * 3.4);
    return (
      <Group {...common}>
        <Line points={a.points.flatMap(px)} stroke={s.stroke} strokeWidth={sw} dash={dash} lineCap="round" lineJoin="round" hitStrokeWidth={hit} shadowColor={selected ? HANDLE : s.stroke} shadowBlur={selected ? 10 : sw * 2.5} shadowOpacity={0.9} />
        {a.points.map((p, i) => (
          <Ellipse key={i} x={p.x * W} y={p.y * H} radiusX={ring} radiusY={ring * 0.42} stroke={s.stroke} strokeWidth={Math.max(2, sw * 0.6)} fill={rgba(s.stroke, Math.max(0.12, s.fillOpacity))} shadowColor={s.stroke} shadowBlur={sw * 2} shadowOpacity={0.7} listening={false} />
        ))}
      </Group>
    );
  }

  if (a.kind === "measurement") {
    const [p0, p1] = [a.points[0]!, a.points[a.points.length - 1]!];
    const x0 = p0.x * W, y0 = p0.y * H, x1 = p1.x * W, y1 = p1.y * H;
    const angle = Math.atan2(y1 - y0, x1 - x0);
    const tx = Math.sin(angle) * (sw * 2.5);
    const ty = -Math.cos(angle) * (sw * 2.5);
    const label = ("text" in a ? a.text ?? "" : "").trim();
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

  if (a.kind === "rectangle") {
    return (
      <Group {...boxProps}>
        <Rect width={w} height={h} stroke={s.stroke} strokeWidth={sw} dash={dash} fill={rgba(s.stroke, s.fillOpacity)} cornerRadius={2} strokeScaleEnabled={false} {...glow} />
      </Group>
    );
  }
  if (a.kind === "ellipse") {
    return (
      <Group {...boxProps}>
        <Ellipse x={w / 2} y={h / 2} radiusX={w / 2} radiusY={h / 2} stroke={s.stroke} strokeWidth={sw} dash={dash} fill={rgba(s.stroke, s.fillOpacity)} strokeScaleEnabled={false} {...glow} />
      </Group>
    );
  }
  if (a.kind === "spotlight") {
    const baseY = h * 0.86;
    const ry = Math.max(4, h * 0.12);
    return (
      <Group {...boxProps}>
        <Line
          points={[w * 0.4, 0, w * 0.6, 0, w, baseY, 0, baseY]}
          closed
          fillLinearGradientStartPoint={{ x: 0, y: 0 }}
          fillLinearGradientEndPoint={{ x: 0, y: baseY }}
          fillLinearGradientColorStops={[0, rgba(s.stroke, 0), 1, rgba(s.stroke, Math.max(0.15, s.fillOpacity * 1.5))]}
        />
        <Ellipse
          x={w / 2}
          y={baseY}
          radiusX={w / 2}
          radiusY={ry}
          stroke={s.stroke}
          strokeWidth={sw}
          dash={dash}
          fillRadialGradientStartPoint={{ x: 0, y: 0 }}
          fillRadialGradientEndPoint={{ x: 0, y: 0 }}
          fillRadialGradientStartRadius={0}
          fillRadialGradientEndRadius={w / 2}
          fillRadialGradientColorStops={[0, rgba(s.stroke, 0.55), 1, rgba(s.stroke, 0.05)]}
          strokeScaleEnabled={false}
          {...glow}
        />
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
        verticalAlign="middle"
        shadowColor="#000"
        shadowBlur={4}
        shadowOpacity={0.9}
        wrap="none"
      />
    </Group>
  );
}
