// Drawing layer for the clip player: the canvas sits over the existing video
// element (no second player), and the toolbar below it saves, reloads and
// exports drawings for the moment being watched.

import { useCallback, useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  Download,
  Grid3x3,
  Layers,
  Link2,
  Loader2,
  Minus,
  Pause,
  Plus,
  Save,
  Scissors,
  Snowflake,
  Trash2,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { qk } from "@/lib/query-keys";
import {
  addDeckSlides as addDeckSlidesFn,
  deleteAnnotation as deleteAnnotationFn,
  listDecks as listDecksFn,
  listAnnotations as listAnnotationsFn,
  saveAnnotation as saveAnnotationFn,
} from "@/lib/telestration.functions";
import { snapshotFrame } from "@/lib/telestration/render";
import {
  shapesSchema,
  type RenderLayer,
  type Shape,
  type ToolKind,
} from "@/lib/telestration/shapes";
import { TelestrationCanvas } from "./telestration-canvas";
import { ToolPalette } from "./tool-palette";
import { CalibrationOverlay, usePerspective } from "./perspective-calibrator";


export function useTelestrationState() {
  const [shapes, setShapes] = useState<Shape[]>([]);
  const [past, setPast] = useState<Shape[][]>([]);
  const [future, setFuture] = useState<Shape[][]>([]);

  const commit = useCallback(
    (next: Shape[]) => {
      setPast((p) => [...p.slice(-40), shapes]);
      setFuture([]);
      setShapes(next);
    },
    [shapes],
  );

  const undo = useCallback(() => {
    setPast((p) => {
      if (p.length === 0) return p;
      const prev = p[p.length - 1]!;
      setFuture((f) => [shapes, ...f]);
      setShapes(prev);
      return p.slice(0, -1);
    });
  }, [shapes]);

  const redo = useCallback(() => {
    setFuture((f) => {
      if (f.length === 0) return f;
      const next = f[0]!;
      setPast((p) => [...p, shapes]);
      setShapes(next);
      return f.slice(1);
    });
  }, [shapes]);

  const reset = useCallback((next: Shape[]) => {
    setShapes(next);
    setPast([]);
    setFuture([]);
  }, []);

  return {
    shapes,
    commit,
    undo,
    redo,
    reset,
    canUndo: past.length > 0,
    canRedo: future.length > 0,
  };
}

export function TelestrationLayer({
  videoRef,
  canvasHost,
  matchId,
  eventId,
  period,
  eventLabel,
}: {
  videoRef: React.RefObject<HTMLVideoElement | null>;
  /** The element stacked over the video that receives the drawing canvas. */
  canvasHost: HTMLElement | null;
  matchId: string;
  eventId?: string | null;
  period?: string | null;
  eventLabel?: string;
}) {
  const queryClient = useQueryClient();
  const [tool, setTool] = useState<ToolKind | "select">("arrow");
  const [color, setColor] = useState<string>("#facc15");
  const [width, setWidth] = useState(5);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [savedId, setSavedId] = useState<string | null>(null);
  const [occlusion, setOcclusion] = useState(true);
  const [maskOperation, setMaskOperation] = useState<"add" | "subtract">("add");
  const [maskFeather, setMaskFeather] = useState(2);
  const [maskExpand, setMaskExpand] = useState(1);
  const [freezeMs, setFreezeMs] = useState(3000);
  // Formation chains: numbered rings joined into a defensive or midfield line.
  const [chainId, setChainId] = useState<string | null>(null);
  const [currentMs, setCurrentMs] = useState(0);
  const [calibrating, setCalibrating] = useState(false);
  const state = useTelestrationState();
  const perspective = usePerspective(matchId, period ?? "first_half");
  const selectedShape = useMemo(
    () => state.shapes.find((shape) => shape.id === selectedId) ?? null,
    [selectedId, state.shapes],
  );

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    const sync = () => setCurrentMs(Math.round((video.currentTime || 0) * 1000));
    sync();
    video.addEventListener("timeupdate", sync);
    video.addEventListener("seeked", sync);
    return () => {
      video.removeEventListener("timeupdate", sync);
      video.removeEventListener("seeked", sync);
    };
  }, [videoRef]);


  const listAnnotations = useServerFn(listAnnotationsFn);
  const saveAnnotation = useServerFn(saveAnnotationFn);
  const deleteAnnotation = useServerFn(deleteAnnotationFn);
  const listDecks = useServerFn(listDecksFn);
  const addDeckSlides = useServerFn(addDeckSlidesFn);
  const [deckId, setDeckId] = useState<string>("");

  const annotationsQ = useQuery({
    queryKey: qk.telestration.annotations(matchId, eventId ?? null),
    queryFn: () => listAnnotations({ data: { match_id: matchId, event_id: eventId ?? null } }),
    enabled: !!matchId,
  });

  // Load the most recent saved drawing for this moment once, so an analyst
  // continues from what was already drawn instead of starting blank.
  const existing = useMemo(() => annotationsQ.data?.[0] ?? null, [annotationsQ.data]);
  useEffect(() => {
    if (!existing) return;
    const parsed = shapesSchema.safeParse(existing.shapes);
    state.reset(parsed.success ? parsed.data : []);
    setNote(existing.note ?? "");
    setSavedId(existing.id);
    setFreezeMs(existing.freeze_ms ?? 3000);
    // Intentionally keyed on the loaded record only.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [existing?.id]);

  const save = useMutation({
    mutationFn: async () => {
      const el = videoRef.current;
      const videoMs = el && Number.isFinite(el.currentTime) ? Math.round(el.currentTime * 1000) : 0;
      return saveAnnotation({
        data: {
          id: savedId,
          match_id: matchId,
          event_id: eventId ?? null,
          period: (period ?? "first_half") as
            | "first_half"
            | "second_half"
            | "extra_time_first"
            | "extra_time_second",
          video_time_ms: Math.max(0, videoMs),
          shapes: state.shapes,
          note: note.trim() ? note.trim() : null,
          freeze_ms: freezeMs,
        },
      });
    },
    onSuccess: (row) => {
      setSavedId(row.id);
      void queryClient.invalidateQueries({ queryKey: qk.telestration.all });
      toast.success("Drawing saved to this moment");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const remove = useMutation({
    mutationFn: async () => {
      if (!savedId) return;
      await deleteAnnotation({ data: { id: savedId } });
    },
    onSuccess: () => {
      setSavedId(null);
      state.reset([]);
      setNote("");
      void queryClient.invalidateQueries({ queryKey: qk.telestration.all });
      toast.success("Drawing removed");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const decksQ = useQuery({ queryKey: qk.telestration.decks(), queryFn: () => listDecks() });

  // Adding the moment to a meeting saves the drawing first, so the slide always
  // presents what the analyst is looking at right now.
  const addToMeeting = useMutation({
    mutationFn: async () => {
      if (!deckId) return;
      const row = await save.mutateAsync();
      await addDeckSlides({
        data: {
          deck_id: deckId,
          slides: [
            {
              match_id: matchId,
              event_id: eventId ?? null,
              annotation_id: row?.id ?? null,
              title: eventLabel ?? null,
              note: note.trim() ? note.trim() : null,
            },
          ],
        },
      });
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: qk.telestration.all });
      toast.success("Moment added to the meeting");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const freeze = useCallback(() => {
    videoRef.current?.pause();
  }, [videoRef]);

  const stepFrame = useCallback(
    (dir: -1 | 1) => {
      const el = videoRef.current;
      if (!el || !Number.isFinite(el.duration)) return;
      el.pause();
      el.currentTime = Math.min(Math.max(0, el.currentTime + dir * (1 / 25)), el.duration);
    },
    [videoRef],
  );

  const exportImage = useCallback(() => {
    const el = videoRef.current;
    if (!el) return;
    // The export uses the same mask as the screen, so the picture an analyst
    // shares matches exactly what they saw.
    const url = snapshotFrame(el, state.shapes, 1920, {
      perspective: perspective.homography,
      timeMs: currentMs,
    });
    if (!url) {
      toast.error("This frame could not be exported — the video file does not allow copying it");
      return;
    }
    const link = document.createElement("a");
    link.href = url;
    link.download = `${(eventLabel ?? "moment").replace(/[^a-z0-9]+/gi, "-").toLowerCase()}.png`;
    link.click();
  }, [currentMs, eventLabel, perspective.homography, state.shapes, videoRef]);


  const askText = useCallback(() => window.prompt("Text to show on the video"), []);

  const removeSelected = useCallback(() => {
    if (!selectedId) return;
    state.commit(state.shapes.filter((s) => s.id !== selectedId));
    setSelectedId(null);
  }, [selectedId, state]);

  const updateSelected = useCallback(
    (patch: Partial<Shape>) => {
      if (!selectedId) return;
      state.commit(state.shapes.map((shape) => (shape.id === selectedId ? { ...shape, ...patch } : shape)));
    },
    [selectedId, state],
  );

  const trackSelectedMask = useCallback(() => {
    if (!selectedShape || selectedShape.kind !== "player_mask") return;
    updateSelected({ maskSource: "manual", maskConfidence: 1 });
    toast.info("Automatic tracking needs the instance-segmentation service. This correction remains on its exact frame.");
  }, [currentMs, selectedShape, updateSelected]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && /input|textarea/i.test(target.tagName)) return;
      if (e.key === "Delete" || e.key === "Backspace") removeSelected();
      if (e.key === ",") stepFrame(-1);
      if (e.key === ".") stepFrame(1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [removeSelected, stepFrame]);

  return (
    <div className="space-y-2">
      <ToolPalette
        tool={tool}
        onToolChange={setTool}
        color={color}
        onColorChange={setColor}
        width={width}
        onWidthChange={setWidth}
        onUndo={state.undo}
        onRedo={state.redo}
        onClear={() => {
          state.commit([]);
          setSelectedId(null);
        }}
        onDeleteSelected={removeSelected}
        hasSelection={!!selectedId}
        canUndo={state.canUndo}
        canRedo={state.canRedo}
      />
      <div className="flex flex-wrap items-center gap-2 rounded-md border bg-muted/30 p-2">
        <span className="text-xs font-medium">Formation</span>
        <Button
          size="sm"
          variant={tool === "marker" && !chainId ? "default" : "outline"}
          onClick={() => {
            setTool("marker");
            setChainId(null);
          }}
          title="Place a single numbered ring at a player's feet"
        >
          <Users className="mr-1 h-4 w-4" /> Player ring
        </Button>
        <Button
          size="sm"
          variant={tool === "marker" && chainId ? "default" : "outline"}
          onClick={() => {
            setTool("marker");
            setChainId((current) => current ?? `c${Date.now().toString(36)}`);
          }}
          title="Click each player of a line: rings are numbered 1 → 2 → 3 and joined"
        >
          <Link2 className="mr-1 h-4 w-4" /> Connect chain (1 → 2 → 3)
        </Button>
        <Button
          size="sm"
          variant="outline"
          disabled={!chainId}
          onClick={() => setChainId(null)}
          title="Finish this line and start a new one on the next click"
        >
          Break chain
        </Button>
        <span className="text-xs text-muted-foreground">
          Rings sit on the grass at the players' feet, so bodies stay fully visible.
        </span>
      </div>
      {selectedShape && selectedShape.kind !== "player_mask" && (
        <div className="flex flex-wrap items-center gap-2 rounded-md border bg-muted/30 p-2">
          <span className="text-xs font-medium">Selected drawing</span>
          <select
            aria-label="Drawing layer"
            className="h-8 w-44 rounded-md border bg-background px-2 text-xs"
            value={selectedShape.renderLayer ?? "behind_players"}
            onChange={(event) => updateSelected({ renderLayer: event.target.value as RenderLayer })}
          >
            <option value="behind_players">Behind players</option>
            <option value="above_players">Above players</option>
            <option value="screen_space">Screen space</option>
          </select>
          <label className="flex items-center gap-2 text-xs">
            Opacity
            <input
              aria-label="Drawing opacity"
              type="range"
              min="0.1"
              max="1"
              step="0.1"
              value={selectedShape.opacity ?? 1}
              onChange={(event) => updateSelected({ opacity: Number(event.target.value) })}
            />
          </label>
          <Button size="sm" variant="outline" onClick={() => updateSelected({ dashed: !selectedShape.dashed })}>
            {selectedShape.dashed ? "Solid line" : "Dashed line"}
          </Button>
        </div>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <Button size="sm" variant="outline" onClick={freeze}>
          <Snowflake className="mr-1 h-4 w-4" /> Freeze frame
        </Button>
        {/* Direct buttons: a dropdown inside this popup locked the browser. */}
        <div className="flex items-center gap-1" role="group" aria-label="Freeze duration">
          {[500, 1000, 2000, 3000, 5000].map((duration) => (
            <Button
              key={duration}
              size="sm"
              variant={freezeMs === duration ? "default" : "outline"}
              onClick={() => setFreezeMs(duration)}
            >
              {duration / 1000}s
            </Button>
          ))}
        </div>
        <span className="text-xs tabular-nums text-muted-foreground">
          {(currentMs / 1000).toFixed(3)}s
        </span>
        <Button size="sm" variant="outline" onClick={() => stepFrame(-1)}>
          <Pause className="mr-1 h-4 w-4" /> Frame back
        </Button>
        <Button size="sm" variant="outline" onClick={() => stepFrame(1)}>
          Frame forward
        </Button>
        <Button size="sm" variant="outline" onClick={exportImage}>
          <Download className="mr-1 h-4 w-4" /> Export image
        </Button>
        <Button size="sm" onClick={() => save.mutate()} disabled={save.isPending}>
          {save.isPending ? (
            <Loader2 className="mr-1 h-4 w-4 animate-spin" />
          ) : (
            <Save className="mr-1 h-4 w-4" />
          )}
          {savedId ? "Update drawing" : "Save drawing"}
        </Button>
        {savedId && (
          <Button size="sm" variant="ghost" onClick={() => remove.mutate()}>
            <Trash2 className="mr-1 h-4 w-4" /> Remove
          </Button>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button
          size="sm"
          variant={occlusion ? "default" : "outline"}
          onClick={() => setOcclusion((v) => !v)}
          title="Uses saved instance masks and manual corrections; no grass-colour fallback"
        >
          <Layers className="mr-1 h-4 w-4" />
          {occlusion ? "Players in front: on" : "Players in front: off"}
        </Button>
        {occlusion && (
          <Button
            size="sm"
            variant={tool === "player_mask" ? "default" : "outline"}
            onClick={() => setTool(tool === "player_mask" ? "select" : "player_mask")}
            title="Click around a player's complete body, then press Enter"
          >
            <Scissors className="mr-1 h-4 w-4" /> Manual mask
          </Button>
        )}
        {occlusion && tool === "player_mask" && (
          <>
            <Button size="sm" variant={maskOperation === "add" ? "default" : "outline"} onClick={() => setMaskOperation("add")}>
              <Plus className="mr-1 h-4 w-4" /> Add mask
            </Button>
            <Button size="sm" variant={maskOperation === "subtract" ? "default" : "outline"} onClick={() => setMaskOperation("subtract")}>
              <Minus className="mr-1 h-4 w-4" /> Subtract
            </Button>
          </>
        )}
        {selectedShape?.kind === "player_mask" && (
          <>
            <Button size="sm" variant="outline" onClick={() => updateSelected({ expand: Math.min(24, (selectedShape.expand ?? 0) + 1) })}>Expand</Button>
            <Button size="sm" variant="outline" onClick={() => updateSelected({ expand: Math.max(-24, (selectedShape.expand ?? 0) - 1) })}>Shrink</Button>
            <Button size="sm" variant="outline" onClick={() => updateSelected({ feather: ((selectedShape.feather ?? 2) + 1) % 7 })}>Feather {selectedShape.feather ?? 2}px</Button>
            <Button size="sm" variant="outline" onClick={trackSelectedMask}>Track player</Button>
            <span className="text-xs text-muted-foreground">Confidence {Math.round((selectedShape.maskConfidence ?? 1) * 100)}%</span>
          </>
        )}
        <Button size="sm" variant="outline" onClick={() => setCalibrating(true)}>
          <Grid3x3 className="mr-1 h-4 w-4" />
          {perspective.hasCalibration ? "Re-set pitch perspective" : "Set pitch perspective"}
        </Button>
        {perspective.hasCalibration && (
          <Button
            size="sm"
            variant={perspective.enabled ? "default" : "outline"}
            onClick={() => perspective.setEnabled(!perspective.enabled)}
          >
            {perspective.enabled ? "Perspective: on" : "Perspective: off"}
          </Button>
        )}
        <span className="text-xs text-muted-foreground">
          {perspective.hasCalibration
            ? "Rings, zones and offside lines follow the camera angle."
            : "Mark four pitch corners once per half for angled rings and offside lines."}
        </span>
      </div>
      {occlusion && !state.shapes.some((shape) => shape.kind === "player_mask") && (
        <p className="text-xs text-amber-500">
          Automatic instance segmentation is not configured. Mark complete player bodies with Manual mask; grass-colour isolation is not used.
        </p>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <select
          aria-label="Add to tactical meeting"
          className="h-9 w-56 rounded-md border bg-background px-2 text-sm"
          value={deckId}
          onChange={(event) => setDeckId(event.target.value)}
        >
          <option value="">Add to tactical meeting…</option>
          {(decksQ.data ?? []).map((deck) => (
            <option key={deck.id} value={deck.id}>
              {deck.title}
            </option>
          ))}
        </select>
        <Button
          size="sm"
          variant="outline"
          disabled={!deckId || addToMeeting.isPending}
          onClick={() => addToMeeting.mutate()}
        >
          {addToMeeting.isPending && <Loader2 className="mr-1 h-4 w-4 animate-spin" />}
          Add this moment
        </Button>
        {(decksQ.data ?? []).length === 0 && (
          <span className="text-xs text-muted-foreground">
            No meetings yet — create one in Tactical Meetings first.
          </span>
        )}
      </div>
      <Input
        value={note}
        onChange={(e) => setNote(e.target.value)}
        placeholder="Coaching note for this moment (optional)"
        maxLength={600}
      />
      {canvasHost &&
        createPortal(
          <>
            <TelestrationCanvas
              shapes={state.shapes}
              onChange={state.commit}
              tool={tool}
              color={color}
              width={width}
              selectedId={selectedId}
              onSelect={setSelectedId}
              askText={askText}
              perspective={perspective.homography}
              playerMask={null}
              timeMs={currentMs}
              maskOperation={maskOperation}
              maskFeather={maskFeather}
              maskExpand={maskExpand}
              occlusionEnabled={occlusion}
              markerChainId={chainId}
            />
            {calibrating && (
              <CalibrationOverlay
                onDone={(points) => {
                  perspective.save(points);
                  setCalibrating(false);
                  toast.success("Pitch perspective set for this half");
                }}
                onCancel={() => setCalibrating(false)}
              />
            )}
          </>,
          canvasHost,
        )}
    </div>
  );
}
