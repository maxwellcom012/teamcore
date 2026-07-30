import { useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "@tanstack/react-router";
import { Loader2, ArrowDown } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Pull-to-refresh, iOS/Android app style. Wraps a scrollable region.
 * Triggers when the user pulls down at the very top of the scroll area.
 */
export function PullToRefresh({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  const router = useRouter();
  const qc = useQueryClient();

  const scrollRef = useRef<HTMLDivElement | null>(null);
  const startY = useRef<number | null>(null);
  const pulling = useRef(false);

  const [distance, setDistance] = useState(0);
  const [refreshing, setRefreshing] = useState(false);

  const THRESHOLD = 70;
  const MAX = 110;

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;

    function onTouchStart(e: TouchEvent) {
      if (!el || refreshing) return;
      // Only arm for a single finger at the very top; multi-touch (pinch/zoom)
      // and mid-scroll positions must stay fully native.
      if (e.touches.length !== 1 || el.scrollTop > 0) {
        startY.current = null;
        return;
      }
      startY.current = e.touches[0].clientY;
      pulling.current = false;
    }

    function onTouchMove(e: TouchEvent) {
      if (startY.current == null || refreshing) return;
      if (!el || e.touches.length !== 1 || el.scrollTop > 0) {
        startY.current = null;
        pulling.current = false;
        setDistance(0);
        return;
      }
      const dy = e.touches[0].clientY - startY.current;
      // Downward-only, and only after a deliberate drag so normal upward
      // scrolling is never intercepted.
      if (dy <= 12) {
        if (pulling.current) setDistance(0);
        pulling.current = false;
        return;
      }
      const eased = Math.min(MAX, (dy - 12) * 0.5);
      pulling.current = eased > 4;
      if (pulling.current) {
        // Prevent the browser's native overscroll while we handle the gesture.
        if (e.cancelable) e.preventDefault();
        setDistance(eased);
      }
    }

    async function onTouchEnd() {
      if (startY.current == null) return;
      startY.current = null;
      const shouldRefresh = distance >= THRESHOLD && !refreshing;
      if (shouldRefresh) {
        setRefreshing(true);
        setDistance(56);
        try {
          await Promise.all([router.invalidate(), qc.invalidateQueries()]);
        } catch {
          /* swallow — pull-to-refresh should never break the UI */
        } finally {
          setRefreshing(false);
          setDistance(0);
        }
      } else {
        setDistance(0);
      }
      pulling.current = false;
    }

    el.addEventListener("touchstart", onTouchStart, { passive: true });
    el.addEventListener("touchmove", onTouchMove, { passive: false });
    el.addEventListener("touchend", onTouchEnd, { passive: true });
    el.addEventListener("touchcancel", onTouchEnd, { passive: true });

    return () => {
      el.removeEventListener("touchstart", onTouchStart);
      el.removeEventListener("touchmove", onTouchMove);
      el.removeEventListener("touchend", onTouchEnd);
      el.removeEventListener("touchcancel", onTouchEnd);
    };
  }, [router, qc, refreshing, distance]);

  const progress = Math.min(1, distance / THRESHOLD);
  const showIndicator = distance > 0 || refreshing;

  return (
    <div className={cn("relative flex-1 overflow-hidden", className)}>
      {/* Refresh indicator */}
      <div
        aria-hidden={!showIndicator}
        className={cn(
          "pointer-events-none absolute left-1/2 top-2 z-40 -translate-x-1/2 transition-opacity",
          showIndicator ? "opacity-100" : "opacity-0",
        )}
        style={{
          transform: `translate(-50%, ${Math.max(0, distance - 32)}px)`,
        }}
      >
        <div className="flex items-center gap-2 rounded-full border border-border bg-background/95 px-3 py-1.5 text-xs font-medium text-foreground shadow-md backdrop-blur">
          {refreshing ? (
            <>
              <Loader2 className="h-3.5 w-3.5 animate-spin text-primary" />
              Refreshing…
            </>
          ) : (
            <>
              <ArrowDown
                className="h-3.5 w-3.5 text-primary transition-transform"
                style={{
                  transform: `rotate(${progress >= 1 ? 180 : 0}deg)`,
                }}
              />
              {progress >= 1 ? "Release to refresh" : "Pull to refresh"}
            </>
          )}
        </div>
      </div>

      <div
        ref={scrollRef}
        className="h-full w-full overflow-y-auto [-webkit-overflow-scrolling:touch]"
        style={{
          touchAction: "pan-y",
          transform: distance > 0 ? `translateY(${distance}px)` : undefined,
          transition: refreshing || distance === 0 ? "transform 200ms ease-out" : "none",
          overscrollBehaviorY: "contain",
        }}
      >
        {children}
      </div>
    </div>
  );
}
