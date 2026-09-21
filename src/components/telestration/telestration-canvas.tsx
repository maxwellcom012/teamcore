// Drawing surface placed exactly over a video element. Pointer input builds
// shapes in normalized frame coordinates; the shared renderer draws them, so the
// editor, the meeting presenter and the exported image always match.
//
// Ground shapes are composed through the player mask, which is what keeps the
// people in the frame in front of the drawing.

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { compositeLayers, drawManualMasks } from "@/lib/telestration/render";
import type { Homography } from "@/lib/telestration/homography";
import { hitTest, moveShape } from "@/lib/telestration/hit-test";
import {
  clamp01,
  isComplete,
  newShapeId,
  DEFAULT_LAYER,
  type Point,
  type Shape,
  type ToolKind,
} from "@/lib/telestration/shapes";

export function TelestrationCanvas({
  shapes,
  onChange,
  tool,
  color,
  width,
  readOnly = false,
  selectedId,
  onSelect,
  askText,
  perspective,
  playerMask,
  timeMs,
  maskOperation = "add",
  maskFeather = 2,
  maskExpand = 0,
  occlusionEnabled = true,
  markerChainId = null,
}: {
  shapes: Shape[];
  onChange: (next: Shape[]) => void;
  tool: ToolKind | "select";
  color: string;
  width: number;
  readOnly?: boolean;
  selectedId?: string | null;
  onSelect?: (id: string | null) => void;
  /** Asks the user for the label of a text/counter/marker shape. */
  askText?: () => string | null;
  /** Pitch-plane calibration; ground shapes follow the camera angle when set. */
  perspective?: Homography | null;
  /** Person silhouette for the current frame; null draws flat. */
  playerMask?: CanvasImageSource | null;
  /** Clip time in ms for animated shapes. */
  timeMs?: number;
  maskOperation?: "add" | "subtract";
  maskFeather?: number;
  maskExpand?: number;
  occlusionEnabled?: boolean;
  /** When set, player markers are numbered and joined into this tactical chain. */
  markerChainId?: string | null;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const groundRef = useRef<HTMLCanvasElement | null>(null);
  const maskRef = useRef<HTMLCanvasElement | null>(null);
  const [draft, setDraft] = useState<Shape | null>(null);
  const dragRef = useRef<{ id: string; last: Point } | null>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });

  // Keep the backing store the same size as the displayed box.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const observer = new ResizeObserver(() => {
      const rect = canvas.getBoundingClientRect();
      const dpr = window.devicePixelRatio || 1;
      canvas.width = Math.max(1, Math.round(rect.width * dpr));
      canvas.height = Math.max(1, Math.round(rect.height * dpr));
      setSize({ w: canvas.width, h: canvas.height });
    });
    observer.observe(canvas);
    return () => observer.disconnect();
  }, []);

  const visible = useMemo(() => (draft ? [...shapes, draft] : shapes), [shapes, draft]);
  const manualMasks = useMemo(
    () => occlusionEnabled && visible.some((s) => s.kind === "player_mask"),
    [occlusionEnabled, visible],
  );

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Segmented players plus any manual mask polygons form one mask.
    let mask: CanvasImageSource | null = occlusionEnabled ? (playerMask ?? null) : null;
    if (occlusionEnabled && (playerMask || manualMasks)) {
      const combined = maskRef.current ?? document.createElement("canvas");
      maskRef.current = combined;
      combined.width = canvas.width;
      combined.height = canvas.height;
      const mctx = combined.getContext("2d");
      if (mctx) {
        mctx.clearRect(0, 0, combined.width, combined.height);
        if (playerMask) mctx.drawImage(playerMask, 0, 0, combined.width, combined.height);
        drawManualMasks(
          mctx,
          visible,
          combined.width,
          combined.height,
          timeMs,
        );
        mask = combined;
      }
    }

    compositeLayers(ctx, visible, canvas.width, canvas.height, {
      perspective: perspective ?? null,
      timeMs,
      mask,
      scratch: groundRef.current ?? undefined,
    });
    if (!groundRef.current) groundRef.current = document.createElement("canvas");

    // Manual masks are invisible in the composite, so their outline is shown
    // while editing to make them selectable and obvious.
    for (const shape of visible) {
      if (shape.kind !== "player_mask" || shape.hidden || readOnly) continue;
      ctx.save();
      ctx.strokeStyle = shape.maskOperation === "subtract" ? "#fb7185" : "#a78bfa";
      ctx.setLineDash([5, 4]);
      ctx.lineWidth = 2;
      ctx.beginPath();
      shape.points.forEach((p, i) => {
        const x = p.x * canvas.width;
        const y = p.y * canvas.height;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.closePath();
      ctx.stroke();
      ctx.restore();
    }

    if (selectedId) {
      const shape = shapes.find((s) => s.id === selectedId);
      if (shape && shape.points[0]) {
        ctx.save();
        ctx.strokeStyle = "#ffffff";
        ctx.setLineDash([6, 4]);
        ctx.lineWidth = 2;
        const xs = shape.points.map((p) => p.x * canvas.width);
        const ys = shape.points.map((p) => p.y * canvas.height);
        const pad = 12;
        ctx.strokeRect(
          Math.min(...xs) - pad,
          Math.min(...ys) - pad,
          Math.max(...xs) - Math.min(...xs) + pad * 2,
          Math.max(...ys) - Math.min(...ys) + pad * 2,
        );
        ctx.restore();
      }
    }
  }, [
    visible,
    size,
    selectedId,
    shapes,
    perspective,
    playerMask,
    manualMasks,
    readOnly,
    timeMs,
    occlusionEnabled,
  ]);


  const toPoint = useCallback((e: React.PointerEvent): Point => {
    const rect = (e.target as HTMLCanvasElement).getBoundingClientRect();
    return {
      x: clamp01((e.clientX - rect.left) / Math.max(1, rect.width)),
      y: clamp01((e.clientY - rect.top) / Math.max(1, rect.height)),
    };
  }, []);

  const onPointerDown = useCallback(
    (e: React.PointerEvent<HTMLCanvasElement>) => {
      if (readOnly) return;
      e.currentTarget.setPointerCapture(e.pointerId);
      const point = toPoint(e);

      if (tool === "select") {
        const hit = hitTest(
          point,
          shapes.filter((s) => !s.locked && !s.hidden),
        );
        onSelect?.(hit?.id ?? null);
        if (hit) dragRef.current = { id: hit.id, last: point };
        return;
      }

      if (tool === "marker") {
        // In chain mode each click drops the next numbered ring and joins it to
        // the previous one, which is how a line of four is marked.
        const inChain = markerChainId
          ? shapes.filter((s) => s.kind === "marker" && s.chainId === markerChainId)
          : [];
        const label = markerChainId ? String(inChain.length + 1) : (askText?.() ?? null);
        if (!label) return;
        onChange([
          ...shapes,
          {
            id: newShapeId(),
            kind: "marker",
            points: [point],
            color,
            width,
            label,
            fill: 0.2,
            renderLayer: DEFAULT_LAYER.marker,
            ...(markerChainId
              ? { chainId: markerChainId, chainIndex: inChain.length + 1 }
              : {}),
          },
        ]);
        return;
      }

      if (tool === "text" || tool === "counter") {
        const label = askText?.() ?? null;
        if (!label) return;
        onChange([
          ...shapes,
          {
            id: newShapeId(),
            kind: tool,
            points: [point],
            color,
            width,
            label,
            renderLayer: DEFAULT_LAYER[tool],
          },
        ]);
        return;
      }

      if (tool === "polygon" || tool === "line_group" || tool === "player_mask") {
        // Click-by-click shapes: each click extends the open draft.
        setDraft((prev) =>
          prev && prev.kind === tool
            ? { ...prev, points: [...prev.points, point] }
            : {
                id: newShapeId(),
                kind: tool,
                points: [point],
                color,
                width,
                fill: tool === "polygon" ? 0.2 : undefined,
                renderLayer: DEFAULT_LAYER[tool],
                maskOperation: tool === "player_mask" ? maskOperation : undefined,
                maskSource: tool === "player_mask" ? "manual" : undefined,
                maskConfidence: tool === "player_mask" ? 1 : undefined,
                trackingId: tool === "player_mask" ? newShapeId() : undefined,
                feather: tool === "player_mask" ? maskFeather : undefined,
                expand: tool === "player_mask" ? maskExpand : undefined,
                startTimeMs: tool === "player_mask" ? timeMs : undefined,
                endTimeMs: tool === "player_mask" && timeMs !== undefined ? timeMs + 80 : undefined,
              },
        );
        return;
      }

      setDraft({
        id: newShapeId(),
        kind: tool,
        points: tool === "curved_arrow" ? [point, point, point] : [point, point],
        color,
        width,
        fill: tool === "rect" ? 0.2 : undefined,
        renderLayer: DEFAULT_LAYER[tool],
      });

    },
    [askText, color, markerChainId, maskExpand, maskFeather, maskOperation, onChange, onSelect, readOnly, shapes, timeMs, tool, toPoint, width],
  );

  const onPointerMove = useCallback(
    (e: React.PointerEvent<HTMLCanvasElement>) => {
      if (readOnly) return;
      const point = toPoint(e);

      const drag = dragRef.current;
      if (drag) {
        const dx = point.x - drag.last.x;
        const dy = point.y - drag.last.y;
        dragRef.current = { ...drag, last: point };
        onChange(shapes.map((s) => (s.id === drag.id ? moveShape(s, dx, dy) : s)));
        return;
      }

      setDraft((prev) => {
        if (!prev) return prev;
        if (prev.kind === "polygon" || prev.kind === "line_group" || prev.kind === "player_mask")
          return prev;

        if (prev.kind === "pen") return { ...prev, points: [...prev.points, point] };
        if (prev.kind === "curved_arrow") {
          const start = prev.points[0]!;
          const mid = {
            x: (start.x + point.x) / 2,
            y: (start.y + point.y) / 2 - 0.08,
          };
          return { ...prev, points: [start, mid, point] };
        }
        return { ...prev, points: [prev.points[0]!, point] };
      });
    },
    [onChange, readOnly, shapes, toPoint],
  );

  const onPointerUp = useCallback(() => {
    if (readOnly) return;
    dragRef.current = null;
    setDraft((prev) => {
      if (!prev) return null;
      if (prev.kind === "polygon" || prev.kind === "line_group" || prev.kind === "player_mask")
        return prev;

      if (isComplete(prev.kind, prev.points.length)) onChange([...shapes, prev]);
      return null;
    });
  }, [onChange, readOnly, shapes]);

  /** Closes a click-by-click shape (double click or Enter). */
  const commitOpenDraft = useCallback(() => {
    setDraft((prev) => {
      if (!prev) return null;
      if (isComplete(prev.kind, prev.points.length)) onChange([...shapes, prev]);
      return null;
    });
  }, [onChange, shapes]);

  useEffect(() => {
    if (readOnly) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Enter") commitOpenDraft();
      if (e.key === "Escape") setDraft(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [commitOpenDraft, readOnly]);

  return (
    <canvas
      ref={canvasRef}
      className={`absolute inset-0 h-full w-full ${
        readOnly ? "pointer-events-none" : tool === "select" ? "cursor-pointer" : "cursor-crosshair"
      }`}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      onDoubleClick={commitOpenDraft}
    />
  );
}
