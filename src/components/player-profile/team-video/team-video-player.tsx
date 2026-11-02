import { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, RotateCcw, RotateCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatClock, type NavigatorCue } from "@/lib/player-team-match/cues";

export function TeamVideoPlayer({
  src,
  seek,
  current,
  onPrev,
  onNext,
}: {
  src: string | null;
  /** Changes whenever a new seek is requested. */
  seek: { ms: number; nonce: number } | null;
  current?: NavigatorCue;
  onPrev?: () => void;
  onNext?: () => void;
}) {
  const ref = useRef<HTMLVideoElement>(null);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => setState("loading"), [src, attempt]);

  useEffect(() => {
    const v = ref.current;
    if (!v || !seek) return;
    const go = () => {
      v.currentTime = seek.ms / 1000;
      void v.play().catch(() => undefined);
    };
    if (v.readyState >= 1) go();
    else v.addEventListener("loadedmetadata", go, { once: true });
    return () => v.removeEventListener("loadedmetadata", go);
  }, [seek, src]);

  const nudge = (s: number) => {
    const v = ref.current;
    if (v) v.currentTime = Math.max(0, v.currentTime + s);
  };

  if (!src)
    return (
      <div className="grid aspect-video place-items-center rounded-xl border bg-muted p-6 text-center text-sm text-muted-foreground">
        This video can't be played on this device.
      </div>
    );

  return (
    <div className="min-w-0 overflow-hidden rounded-xl border bg-card">
      <div className="relative aspect-video bg-background">
        <video
          key={`${src}-${attempt}`}
          ref={ref}
          className="size-full"
          src={src}
          controls
          preload="metadata"
          playsInline
          onLoadedMetadata={() => setState("ready")}
          onError={() => setState("error")}
        />
        {state === "loading" && (
          <div className="pointer-events-none absolute inset-0 grid place-items-center text-sm text-muted-foreground">
            Loading video…
          </div>
        )}
        {state === "error" && (
          <div className="absolute inset-0 grid place-items-center gap-2 bg-background/90 p-4 text-center text-sm">
            <p>The video could not be loaded.</p>
            <Button size="sm" variant="outline" onClick={() => setAttempt((a) => a + 1)}>
              Retry
            </Button>
          </div>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-2 border-t px-3 py-2 text-sm">
        <span className="min-w-0 flex-1 truncate">
          {current ? (
            <>
              <span className="text-muted-foreground">Now: </span>
              <span className="font-semibold">{current.label}</span>
              <span className="ml-2 font-mono text-xs tabular-nums text-muted-foreground">
                {formatClock(current.startMs)}
              </span>
            </>
          ) : (
            <span className="text-muted-foreground">Select an event to jump to it</span>
          )}
        </span>
        <Button size="icon" variant="ghost" aria-label="Back 5 seconds" onClick={() => nudge(-5)}>
          <RotateCcw className="size-4" />
        </Button>
        <Button size="icon" variant="ghost" aria-label="Forward 5 seconds" onClick={() => nudge(5)}>
          <RotateCw className="size-4" />
        </Button>
        <Button size="sm" variant="outline" onClick={onPrev} disabled={!onPrev}>
          <ChevronLeft className="size-4" /> Prev
        </Button>
        <Button size="sm" variant="outline" onClick={onNext} disabled={!onNext}>
          Next <ChevronRight className="size-4" />
        </Button>
      </div>
    </div>
  );
}
