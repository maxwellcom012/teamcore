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
  Loader2,
  Pause,
  Save,
  Snowflake,
  Trash2,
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { snapshotFrame } from "@/lib/telestration/render";
import {
  QUALITY_LABEL,
  type SegmentationQuality,
} from "@/lib/telestration/segmentation";
import { shapesSchema, type Shape, type ToolKind } from "@/lib/telestration/shapes";
import { TelestrationCanvas } from "./telestration-canvas";
import { ToolPalette } from "./tool-palette";
import { usePlayerMask } from "./use-player-mask";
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
  const [occlusion, setOcclusion] = useState(false);
  const [quality, setQuality] = useState<SegmentationQuality>("balanced");
  const [calibrating, setCalibrating] = useState(false);
  const state = useTelestrationState();
  const perspective = usePerspective(matchId, period ?? "first_half");
  const playerMask = usePlayerMask(videoRef, occlusion, quality);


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
          period: (period ?? "first_half") as "first_half",
          video_time_ms: Math.max(0, videoMs),
          shapes: state.shapes,
          note: note.trim() ? note.trim() : null,
          freeze_ms: 3000,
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
      mask: playerMask.mask,
    });
    if (!url) {
      toast.error("This frame could not be exported — the video file does not allow copying it");
      return;
    }
    const link = document.createElement("a");
    link.href = url;
    link.download = `${(eventLabel ?? "moment").replace(/[^a-z0-9]+/gi, "-").toLowerCase()}.png`;
    link.click();
  }, [eventLabel, playerMask.mask, perspective.homography, state.shapes, videoRef]);


  const askText = useCallback(() => window.prompt("Text to show on the video"), []);

  const removeSelected = useCallback(() => {
    if (!selectedId) return;
    state.commit(state.shapes.filter((s) => s.id !== selectedId));
    setSelectedId(null);
  }, [selectedId, state]);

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
        onClear={() => state.commit([])}
        canUndo={state.canUndo}
        canRedo={state.canRedo}
      />
      <div className="flex flex-wrap items-center gap-2">
        <Button size="sm" variant="outline" onClick={freeze}>
          <Snowflake className="mr-1 h-4 w-4" /> Freeze frame
        </Button>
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
          title="Reads the people in the frame so pitch drawings pass behind them"
        >
          <Layers className="mr-1 h-4 w-4" />
          {occlusion ? "Players in front: on" : "Players in front: off"}
        </Button>
        {occlusion && (
          <Select value={quality} onValueChange={(v) => setQuality(v as SegmentationQuality)}>
            <SelectTrigger className="h-9 w-40">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {(["performance", "balanced", "high"] as SegmentationQuality[]).map((q) => (
                <SelectItem key={q} value={q}>
                  {QUALITY_LABEL[q]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
        {occlusion && (
          <Button
            size="sm"
            variant={tool === "player_mask" ? "default" : "outline"}
            onClick={() => setTool(tool === "player_mask" ? "select" : "player_mask")}
            title="Click around a player to mark them by hand, then press Enter"
          >
            Manual mask
          </Button>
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
      {occlusion && (playerMask.unreadable || playerMask.unreliable) && (
        <p className="text-xs text-amber-500">
          {playerMask.unreadable
            ? "Player isolation unavailable for this frame — the video file does not allow reading it. Use Manual mask."
            : "Player isolation unavailable for this frame — mark the players by hand with Manual mask."}
        </p>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <Select value={deckId} onValueChange={setDeckId}>
          <SelectTrigger className="h-9 w-56">
            <SelectValue placeholder="Add to tactical meeting" />
          </SelectTrigger>
          <SelectContent>
            {(decksQ.data ?? []).map((deck) => (
              <SelectItem key={deck.id} value={deck.id}>
                {deck.title}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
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
              occlusion={occlusion}
              videoRef={videoRef}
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
