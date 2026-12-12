import { useEffect, useRef, useState } from "react";
import { Film, PictureInPicture2, Columns2, X, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";

// Real match footage next to the board, from a file on this device. Played locally
// (never uploaded or saved), so showing a clip cannot change the board or the library.
export type CompanionMode = "pip" | "split";

export function useVideoCompanion() {
  const [url, setUrl] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [mode, setMode] = useState<CompanionMode>("pip");
  useEffect(() => () => { if (url) URL.revokeObjectURL(url); }, [url]);
  const open = (f: File) => { setUrl(URL.createObjectURL(f)); setName(f.name); };
  const close = () => setUrl(null);
  return { url, name, mode, setMode, open, close };
}
export type VideoCompanionState = ReturnType<typeof useVideoCompanion>;

export function VideoCompanionButton({ v }: { v: VideoCompanionState }) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      <input ref={input} type="file" accept="video/*" className="hidden" aria-label="Choose match video"
        onChange={(e) => { const f = e.target.files?.[0]; if (f) v.open(f); e.target.value = ""; }} />
      <Button size="icon" variant={v.url ? "secondary" : "ghost"} className="h-9 w-9" title="Show match video next to the board" aria-label="Match video" aria-pressed={!!v.url}
        onClick={() => (v.url ? v.close() : input.current?.click())}><Film className="h-4 w-4" /></Button>
    </>
  );
}

function Player({ v, compact }: { v: VideoCompanionState; compact: boolean }) {
  return (
    <div className="flex h-full flex-col overflow-hidden rounded-lg border border-border/60 bg-black shadow-2xl">
      <div className="flex items-center gap-1 bg-background/90 px-2 py-1 text-xs">
        <span className="min-w-0 flex-1 truncate" title={v.name}>{v.name}</span>
        <Button size="icon" variant={v.mode === "pip" ? "secondary" : "ghost"} className="h-6 w-6" aria-label="Floating window" title="Floating window" onClick={() => v.setMode("pip")}><PictureInPicture2 className="h-3.5 w-3.5" /></Button>
        <Button size="icon" variant={v.mode === "split" ? "secondary" : "ghost"} className="h-6 w-6" aria-label="Side by side" title="Side by side" onClick={() => v.setMode("split")}><Columns2 className="h-3.5 w-3.5" /></Button>
        <Button size="icon" variant="ghost" className="h-6 w-6" aria-label="Close video" onClick={v.close}><X className="h-3.5 w-3.5" /></Button>
      </div>
      {v.url ? <video src={v.url} controls playsInline className={compact ? "w-full" : "w-full flex-1 object-contain"} /> : (
        <div className="flex flex-1 items-center justify-center p-6 text-xs text-muted-foreground"><Upload className="mr-2 h-4 w-4" />No video</div>
      )}
    </div>
  );
}

/** Floating, draggable picture-in-picture window inside the board frame. */
export function VideoPip({ v }: { v: VideoCompanionState }) {
  const [pos, setPos] = useState({ x: 12, y: 12 });
  const drag = useRef<{ sx: number; sy: number; x: number; y: number } | null>(null);
  if (!v.url || v.mode !== "pip") return null;
  return (
    <div className="absolute z-20 w-[min(42%,420px)]" style={{ right: pos.x, bottom: pos.y }}>
      <div className="h-3 cursor-move rounded-t bg-background/70" title="Drag to move"
        onPointerDown={(e) => { (e.target as HTMLElement).setPointerCapture(e.pointerId); drag.current = { sx: e.clientX, sy: e.clientY, x: pos.x, y: pos.y }; }}
        onPointerMove={(e) => { const d = drag.current; if (d) setPos({ x: Math.max(0, d.x - (e.clientX - d.sx)), y: Math.max(0, d.y - (e.clientY - d.sy)) }); }}
        onPointerUp={() => { drag.current = null; }} />
      <Player v={v} compact />
    </div>
  );
}

export function VideoSplit({ v }: { v: VideoCompanionState }) {
  if (!v.url || v.mode !== "split") return null;
  return <div className="min-h-[240px]"><Player v={v} compact={false} /></div>;
}
