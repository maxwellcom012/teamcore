// Drawing surface placed exactly over a video element. Pointer input builds
// shapes in normalized frame coordinates; the shared renderer draws them, so the
// editor, the meeting presenter and the exported image always match.

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { renderShapes } from "@/lib/telestration/render";
import { hitTest, moveShape } from "@/lib/telestration/hit-test";
import {
  clamp01,
  isComplete,
  newShapeId,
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
}: {
  shapes: Shape[];
  onChange: (next: Shape[]) => void;
  tool: ToolKind | "select";
  color: string;
  width: number;
  readOnly?: boolean;
  selectedId?: string | null;
  onSelect?: (id: string | null) => void;
  /** Asks the user for the label of a text/counter shape. */
  askText?: () => string | null;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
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

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    renderShapes(ctx, visible, canvas.width, canvas.height);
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
  }, [visible, size, selectedId, shapes]);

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
        const hit = hitTest(point, shapes);
        onSelect?.(hit?.id ?? null);
        if (hit) dragRef.current = { id: hit.id, last: point };
        return;
      }

      if (tool === "text" || tool === "counter") {
        const label = askText?.() ?? null;
        if (!label) return;
        onChange([
          ...shapes,
          { id: newShapeId(), kind: tool, points: [point], color, width, label },
        ]);
        return;
      }

      if (tool === "polygon" || tool === "line_group") {
        // Click-by-click shapes: each click extends the open draft.
        setDraft((prev) =>
          prev && prev.kind === tool
            ? { ...prev, points: [...prev.points, point] }
            : { id: newShapeId(), kind: tool, points: [point], color, width, fill: 0.2 },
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
      });
    },
    [askText, color, onChange, onSelect, readOnly, shapes, tool, toPoint, width],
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
        if (prev.kind === "polygon" || prev.kind === "line_group") return prev;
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
      if (prev.kind === "polygon" || prev.kind === "line_group") return prev;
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
