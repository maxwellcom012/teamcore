import { useCallback, useEffect, useRef, useState } from "react";
import { Check, ChevronsRight, Loader2 } from "lucide-react";

/**
 * Swipe-to-complete control. Player drags the knob from left (pending) to
 * right (completed). On release beyond the threshold it calls `onComplete`.
 */
export function SlideToComplete({
  onComplete,
  disabled,
  label = "Slide to complete",
  loading,
}: {
  onComplete: () => void;
  disabled?: boolean;
  label?: string;
  loading?: boolean;
}) {
  const trackRef = useRef<HTMLDivElement>(null);
  const [x, setX] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [done, setDone] = useState(false);
  const knobSize = 44;

  const getMaxX = useCallback(() => {
    const w = trackRef.current?.clientWidth ?? 0;
    return Math.max(0, w - knobSize - 4);
  }, []);

  const finish = useCallback(() => {
    setDone(true);
    setX(getMaxX());
    onComplete();
  }, [getMaxX, onComplete]);

  useEffect(() => {
    if (!dragging) return;
    const onMove = (clientX: number) => {
      const rect = trackRef.current?.getBoundingClientRect();
      if (!rect) return;
      const raw = clientX - rect.left - knobSize / 2;
      const max = getMaxX();
      setX(Math.max(0, Math.min(max, raw)));
    };
    const onMouseMove = (e: MouseEvent) => onMove(e.clientX);
    const onTouchMove = (e: TouchEvent) => onMove(e.touches[0]?.clientX ?? 0);
    const onUp = () => {
      setDragging(false);
      const max = getMaxX();
      if (x >= max * 0.85) {
        finish();
      } else {
        setX(0);
      }
    };
    window.addEventListener("mousemove", onMouseMove);
    window.addEventListener("touchmove", onTouchMove, { passive: false });
    window.addEventListener("mouseup", onUp);
    window.addEventListener("touchend", onUp);
    return () => {
      window.removeEventListener("mousemove", onMouseMove);
      window.removeEventListener("touchmove", onTouchMove);
      window.removeEventListener("mouseup", onUp);
      window.removeEventListener("touchend", onUp);
    };
  }, [dragging, x, getMaxX, finish]);

  const pct = trackRef.current ? x / Math.max(1, getMaxX()) : 0;
  const isDisabled = disabled || done || loading;

  return (
    <div
      ref={trackRef}
      className={`relative h-12 w-full min-w-[220px] select-none overflow-hidden rounded-full border border-border bg-muted/50 ${
        isDisabled ? "opacity-70" : ""
      }`}
    >
      <div
        className="absolute inset-y-0 left-0 bg-gradient-to-r from-primary/40 to-primary/70 transition-[width]"
        style={{ width: `${x + knobSize}px` }}
      />
      <div className="pointer-events-none absolute inset-0 flex items-center justify-center gap-1 text-xs font-medium uppercase tracking-wider text-muted-foreground">
        {done ? (
          <span className="flex items-center gap-1 text-primary">
            <Check className="h-4 w-4" /> Completed
          </span>
        ) : (
          <span style={{ opacity: 1 - pct }}>{label}</span>
        )}
      </div>
      <button
        type="button"
        disabled={isDisabled}
        onMouseDown={() => !isDisabled && setDragging(true)}
        onTouchStart={() => !isDisabled && setDragging(true)}
        aria-label={label}
        className={`absolute top-1/2 -translate-y-1/2 flex items-center justify-center rounded-full bg-primary text-primary-foreground shadow-md transition-transform ${
          dragging ? "" : "transition-[left] duration-200"
        } ${isDisabled ? "cursor-default" : "cursor-grab active:cursor-grabbing"}`}
        style={{ left: `${x + 2}px`, height: knobSize, width: knobSize }}
      >
        {loading ? (
          <Loader2 className="h-5 w-5 animate-spin" />
        ) : done ? (
          <Check className="h-5 w-5" />
        ) : (
          <ChevronsRight className="h-5 w-5" />
        )}
      </button>
    </div>
  );
}
