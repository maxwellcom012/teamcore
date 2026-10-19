import { useCallback, useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Separator } from "@/components/ui/separator";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { LiveEventPitch, type LivePoint } from "@/components/live-analysis/live-event-pitch";
import { LiveSetupPanel } from "@/components/live-analysis/live-setup-panel";
import { LiveResultsDashboard } from "@/components/live-analysis/live-results-dashboard";
import { LiveWindowReport } from "@/components/live-analysis/live-window-report";
import { QuickBenchPad, zoneCentre } from "@/components/live-analysis/quick-bench-pad";
import {
  addBookmark,
  listBookmarks,
  removeBookmark,
  updateBookmarkNote,
  type LiveBookmark,
} from "@/lib/live-analysis/bookmarks";
import { useLiveClock } from "@/components/live-analysis/use-live-clock";
import {
  enqueue,
  flushQueue,
  isOnline,
  listQueued,
  newClientEventId,
  queueSize,
} from "@/components/live-analysis/live-queue";
import {
  createLiveEvent,
  deleteLiveEvent,
  deleteLiveSequence,
  getLiveSession,
  saveLiveSequence,
  saveLiveSetup,
  saveLiveTiming,
  type LiveEventInput,
  type LiveSequenceInput,
} from "@/lib/live-analysis/live-analysis.functions";
import {
  CHANNEL_LABELS,
  DEFENSIVE_TYPES,
  EVENT_TYPE_LABELS,
  OFFENSIVE_TYPES,
  OUTCOMES_BY_TYPE,
  OUTCOME_LABELS,
  PERIOD_LABELS,
  SEQUENCE_TYPES,
  canStartPeriod,
  canTag,
  channelFromY,
  clockToMinuteSecond,
  formatClock,
  phaseOfType,
  type LiveChannel,
  type LiveEventRow,
  type LiveEventType,
  type LiveOutcome,
  type LivePeriod,
  type LiveSequenceRow,
  type LiveSetupPosition,
} from "@/lib/live-analysis/taxonomy";
import type { RosterPlayer } from "@/components/matches/squad-picker";
import { cn } from "@/lib/utils";
import { qkLiveSession } from "@/lib/live-analysis/query-keys";
import {
  addLocalEvent,
  addLocalSequence,
  deleteLocalItem,
  getLocalSession,
  isLocalSessionId,
  localSessionPayload,
  pendingCount,
  saveLocalSetup,
  saveLocalTiming,
} from "@/lib/live-analysis/local-sessions";
import { syncDeviceSession } from "@/components/live-analysis/local-sync";
import { useNavigate } from "@tanstack/react-router";

type PendingStep = {
  playerId: string | null;
  label: string;
  x: number;
  y: number;
  clockMs: number;
};

export function LiveAnalysisWorkspace({
  sessionId,
  roster,
}: {
  sessionId: string;
  roster: RosterPlayer[];
}) {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const local = isLocalSessionId(sessionId);
  const [syncing, setSyncing] = useState(false);
  const [quickMode, setQuickMode] = useState(true);
  const [bookmarks, setBookmarks] = useState<LiveBookmark[]>([]);
  useEffect(() => setBookmarks(listBookmarks(sessionId)), [sessionId]);
  const clock = useLiveClock(sessionId);
  const [mode, setMode] = useState<"setup" | "tag" | "report" | "results">("tag");

  // single-event tagging state
  const [point, setPoint] = useState<(LivePoint & { channel: LiveChannel }) | null>(null);
  const [eventType, setEventType] = useState<LiveEventType | null>(null);
  const [eventPlayerId, setEventPlayerId] = useState<string | null>(null);
  const [note, setNote] = useState("");

  // build-up sequence state
  const [seqType, setSeqType] = useState<LiveEventType | null>(null);
  const [steps, setSteps] = useState<PendingStep[]>([]);
  const [stepPoint, setStepPoint] = useState<(LivePoint & { channel: LiveChannel }) | null>(null);
  const [editIndex, setEditIndex] = useState<number | null>(null);

  const [queued, setQueued] = useState(0);
  const [optimistic, setOptimistic] = useState<LiveEventRow[]>([]);

  const q = useQuery({
    queryKey: qkLiveSession(sessionId),
    networkMode: local ? "always" : "online",
    queryFn: async () =>
      local ? localSessionPayload(sessionId) : getLiveSession({ data: { sessionId } }),
    staleTime: 0,
  });

  const session = q.data?.session ?? null;
  const setup = q.data?.setup ?? null;
  const serverEvents = useMemo(() => q.data?.events ?? [], [q.data]);
  const sequences = useMemo<LiveSequenceRow[]>(() => q.data?.sequences ?? [], [q.data]);
  const positions = useMemo(() => (setup?.positions ?? []) as LiveSetupPosition[], [setup]);
  const hasSetup = positions.some((p) => p.player_id);

  const savedClientIds = useMemo(
    () => new Set(serverEvents.map((e) => e.client_event_id)),
    [serverEvents],
  );
  const pendingEvents = useMemo(
    () => optimistic.filter((e) => !savedClientIds.has(e.client_event_id)),
    [optimistic, savedClientIds],
  );
  const events = useMemo(() => [...serverEvents, ...pendingEvents], [serverEvents, pendingEvents]);

  useEffect(() => {
    if (q.data && !hasSetup) setMode("setup");
  }, [q.data, hasSetup]);

  useEffect(() => {
    if (session?.current_period) clock.syncPeriod(session.current_period);
  }, [session?.current_period, clock]);

  const refreshQueued = useCallback(() => setQueued(queueSize(sessionId)), [sessionId]);
  useEffect(refreshQueued, [refreshQueued, serverEvents.length, sequences.length]);

  const senders = useMemo(
    () => ({
      sendEvent: (input: LiveEventInput) => createLiveEvent({ data: input }),
      sendSequence: (input: LiveSequenceInput) => saveLiveSequence({ data: input }),
    }),
    [],
  );

  // Automatic, idempotent retry: on reconnect and periodically while queued.
  useEffect(() => {
    async function flush() {
      const n = await flushQueue(sessionId, senders);
      refreshQueued();
      if (n > 0) {
        toast.success(`${n} queued item${n === 1 ? "" : "s"} synced`);
        void qc.invalidateQueries({ queryKey: qkLiveSession(sessionId) });
      }
    }
    function onOnline() {
      void flush();
    }
    window.addEventListener("online", onOnline);
    const t = setInterval(() => {
      if (listQueued(sessionId).length > 0 && isOnline()) void flush();
    }, 15000);
    return () => {
      window.removeEventListener("online", onOnline);
      clearInterval(t);
    };
  }, [sessionId, senders, qc, refreshQueued]);

  const setupM = useMutation({
    networkMode: local ? "always" : "online",
    mutationFn: (v: {
      formation: string;
      tacticalApproach: string;
      playingStyle: string;
      positions: LiveSetupPosition[];
    }) =>
      local
        ? Promise.resolve(saveLocalSetup(sessionId, v)).then(() => null)
        : saveLiveSetup({ data: { sessionId, ...v } }),
    onSuccess: () => {
      toast.success("Setup saved");
      setMode("tag");
      void qc.invalidateQueries({ queryKey: qkLiveSession(sessionId) });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const timingM = useMutation({
    networkMode: local ? "always" : "online",
    mutationFn: async (v: { period: LivePeriod; action: "start" | "end"; nextPeriod: LivePeriod }) =>
      local
        ? saveLocalTiming(sessionId, { ...v, clockMs: clock.currentMs() })
        : saveLiveTiming({
        data: {
          sessionId,
          period: v.period,
          action: v.action,
          clockMs: clock.currentMs(),
          nextPeriod: v.nextPeriod,
        },
      }),
    onSuccess: (_d, v) => {
      void qc.invalidateQueries({ queryKey: qkLiveSession(sessionId) });
      if (v.action === "end") setMode("report");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const deleteEventM = useMutation({
    networkMode: local ? "always" : "online",
    mutationFn: async (id: string) =>
      local ? deleteLocalItem(sessionId, id) : deleteLiveEvent({ data: { id } }),
    onSuccess: () => {
      toast.success("Event deleted");
      void qc.invalidateQueries({ queryKey: qkLiveSession(sessionId) });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const deleteSeqM = useMutation({
    networkMode: local ? "always" : "online",
    mutationFn: async (id: string) =>
      local ? deleteLocalItem(sessionId, id) : deleteLiveSequence({ data: { id } }),
    onSuccess: () => {
      toast.success("Sequence deleted");
      void qc.invalidateQueries({ queryKey: qkLiveSession(sessionId) });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const period = clock.state.period;
  const clockMs = clock.currentMs();
  const taggingAllowed = canTag(period);

  const playerLabel = useCallback(
    (id: string | null) => {
      if (!id) return "—";
      const slot = positions.find((p) => p.player_id === id);
      if (slot) return slot.label;
      return roster.find((r) => r.id === id)?.full_name ?? "—";
    },
    [positions, roster],
  );
  const playerName = useCallback(
    (id: string | null) => (id ? (roster.find((r) => r.id === id)?.full_name ?? "—") : "—"),
    [roster],
  );

  /** Persists a single live event. Only reports "offline" when it really is. */
  async function persistEvent(input: LiveEventInput) {
    const optimisticRow: LiveEventRow = {
      id: `pending-${input.clientEventId}`,
      session_id: sessionId,
      phase: input.phase,
      event_type: input.eventType,
      outcome: input.outcome,
      channel: input.channel,
      period: input.period,
      clock_ms: input.clockMs,
      minute: input.minute,
      second: input.second,
      x: input.x,
      y: input.y,
      player_id: input.playerId,
      opponent_player_name: null,
      linked_event_id: null,
      note: input.note ?? null,
      client_event_id: input.clientEventId,
      created_at: new Date().toISOString(),
    };
    if (local) {
      addLocalEvent(sessionId, input);
      toast.success(
        `${EVENT_TYPE_LABELS[input.eventType]}${input.outcome ? ` · ${OUTCOME_LABELS[input.outcome]}` : ""} saved on this device`,
      );
      void qc.invalidateQueries({ queryKey: qkLiveSession(sessionId) });
      return;
    }
    setOptimistic((prev) => [...prev, optimisticRow]);
    try {
      await senders.sendEvent(input);
      toast.success(
        `${EVENT_TYPE_LABELS[input.eventType]}${input.outcome ? ` · ${OUTCOME_LABELS[input.outcome]}` : ""} saved`,
      );
      void qc.invalidateQueries({ queryKey: qkLiveSession(sessionId) });
    } catch (err) {
      enqueue({ kind: "event", input, queuedAt: Date.now() });
      refreshQueued();
      if (!isOnline()) {
        toast.warning("Offline — event queued and will sync automatically");
      } else {
        toast.error(`Not saved: ${(err as Error).message} — queued for retry`);
      }
    }
  }

  async function persistSequence(input: LiveSequenceInput) {
    if (local) {
      addLocalSequence(sessionId, input);
      toast.success(`Build-up saved on this device · ${OUTCOME_LABELS[input.outcome]}`);
      void qc.invalidateQueries({ queryKey: qkLiveSession(sessionId) });
      return;
    }
    try {
      await senders.sendSequence(input);
      toast.success(`Build-up saved · ${OUTCOME_LABELS[input.outcome]}`);
      void qc.invalidateQueries({ queryKey: qkLiveSession(sessionId) });
    } catch (err) {
      enqueue({ kind: "sequence", input, queuedAt: Date.now() });
      refreshQueued();
      if (!isOnline()) {
        toast.warning("Offline — build-up queued and will sync automatically");
      } else {
        toast.error(`Not saved: ${(err as Error).message} — queued for retry`);
      }
    }
  }

  function resetSingle() {
    setPoint(null);
    setEventType(null);
    setEventPlayerId(null);
    setNote("");
  }

  async function commitSingle(outcome: LiveOutcome) {
    if (!point || !eventType) return;
    const { minute, second } = clockToMinuteSecond(clockMs, period);
    const input: LiveEventInput = {
      sessionId,
      clientEventId: newClientEventId(),
      phase: phaseOfType(eventType),
      eventType,
      outcome,
      channel: point.channel,
      period,
      clockMs,
      minute,
      second,
      x: point.x,
      y: point.y,
      playerId: eventPlayerId,
      note: note.trim() || null,
    };
    resetSingle();
    await persistEvent(input);
  }

  async function commitQuick(v: {
    type: LiveEventType;
    outcome: LiveOutcome;
    zone: { row: 0 | 1 | 2; col: 0 | 1 | 2 };
    playerId: string | null;
  }) {
    const { minute, second } = clockToMinuteSecond(clockMs, period);
    const { x, y } = zoneCentre(v.zone);
    await persistEvent({
      sessionId,
      clientEventId: newClientEventId(),
      phase: phaseOfType(v.type),
      eventType: v.type,
      outcome: v.outcome,
      channel: channelFromY(y),
      period,
      clockMs,
      minute,
      second,
      x: Math.round(x * 10) / 10,
      y: Math.round(y * 10) / 10,
      playerId: v.playerId,
      note: null,
    });
  }

  function bookmarkNow() {
    if (!taggingAllowed) {
      toast.error("Start a half first");
      return;
    }
    const { minute, second } = clockToMinuteSecond(clockMs, period);
    addBookmark(sessionId, { period, minute, second, note: "" });
    setBookmarks(listBookmarks(sessionId));
    toast.success(`★ Key moment saved at ${minute}'${String(second).padStart(2, "0")}`);
  }

  function addStep(playerId: string | null) {
    if (!stepPoint) return;
    const step: PendingStep = {
      playerId,
      label: playerLabel(playerId),
      x: stepPoint.x,
      y: stepPoint.y,
      clockMs,
    };
    setSteps((prev) => {
      if (editIndex !== null) {
        const next = [...prev];
        next[editIndex] = step;
        return next;
      }
      return [...prev, step];
    });
    setEditIndex(null);
    setStepPoint(null);
  }

  async function finishSequence(outcome: LiveOutcome) {
    if (!seqType || steps.length < 2) return;
    const { minute, second } = clockToMinuteSecond(clockMs, period);
    const last = steps[steps.length - 1]!;
    const codeOf = (id: string | null) => positions.find((p) => p.player_id === id)?.code ?? null;
    // Each consecutive node pair is one pass: passer at (x, y) → receiver at
    // (x_end, y_end). N nodes therefore produce N-1 stored passes.
    const passes = steps.slice(0, -1).map((s, i) => {
      const next = steps[i + 1]!;
      return {
        playerId: s.playerId,
        positionCode: codeOf(s.playerId),
        receiverPlayerId: next.playerId,
        receiverPositionCode: codeOf(next.playerId),
        clockMs: s.clockMs,
        x: s.x,
        y: s.y,
        xEnd: next.x,
        yEnd: next.y,
        channel: channelFromY(s.y),
      };
    });
    const input: LiveSequenceInput = {
      sessionId,
      clientEventId: newClientEventId(),
      eventType: seqType,
      outcome,
      period,
      clockMs,
      minute,
      second,
      channel: channelFromY(last.y),
      note: note.trim() || null,
      steps: passes,
    };
    setSeqType(null);
    setSteps([]);
    setStepPoint(null);
    setNote("");
    await persistSequence(input);
  }

  if (q.isLoading) {
    return <div className="p-6 text-sm text-muted-foreground">Loading live session…</div>;
  }
  if (q.isError) {
    return <div className="p-6 text-sm text-destructive">{(q.error as Error).message}</div>;
  }

  const xi = positions.filter((p) => p.player_id);

  const header = (
    <Card>
      <CardContent className="flex flex-wrap items-center gap-2 py-3">
        <span className="font-mono text-xl font-bold tabular-nums">
          {formatClock(clockMs, period)}
        </span>
        <Badge variant="secondary">{PERIOD_LABELS[period]}</Badge>
        <Badge variant="outline">{events.length} events</Badge>
        <Badge variant="outline">{sequences.length} build-ups</Badge>
        {queued > 0 && <Badge variant="destructive">{queued} queued</Badge>}
        {!isOnline() && <Badge variant="destructive">Offline</Badge>}
        <Separator orientation="vertical" className="mx-1 h-6" />
        <Button
          size="sm"
          disabled={!canStartPeriod(period, "first_half") || timingM.isPending}
          onClick={() => {
            clock.startPeriod("first_half");
            timingM.mutate({ period: "first_half", action: "start", nextPeriod: "first_half" });
          }}
        >
          Start 1st half
        </Button>
        <Button
          size="sm"
          variant="outline"
          disabled={period !== "first_half" || timingM.isPending}
          onClick={() => {
            timingM.mutate({ period: "first_half", action: "end", nextPeriod: "half_time" });
            clock.endPeriod("half_time");
          }}
        >
          End 1st half
        </Button>
        <Button
          size="sm"
          disabled={!canStartPeriod(period, "second_half") || timingM.isPending}
          onClick={() => {
            clock.startPeriod("second_half");
            timingM.mutate({ period: "second_half", action: "start", nextPeriod: "second_half" });
          }}
        >
          Start 2nd half
        </Button>
        <Button
          size="sm"
          variant="outline"
          disabled={period !== "second_half" || timingM.isPending}
          onClick={() => {
            timingM.mutate({ period: "second_half", action: "end", nextPeriod: "full_time" });
            clock.endPeriod("full_time");
          }}
        >
          End 2nd half
        </Button>
        {clock.state.running ? (
          <Button size="sm" variant="ghost" onClick={clock.pause}>
            Pause
          </Button>
        ) : (
          <Button
            size="sm"
            variant="ghost"
            disabled={period !== "first_half" && period !== "second_half"}
            onClick={clock.resume}
          >
            Resume
          </Button>
        )}
      </CardContent>
    </Card>
  );

  async function syncNow() {
    setSyncing(true);
    try {
      const serverId = await syncDeviceSession(sessionId);
      if (serverId) {
        toast.success("Session uploaded to the cloud");
        void navigate({ to: "/live-analysis/$sessionId", params: { sessionId: serverId } });
      } else {
        toast.warning("Part of the session is still waiting — try again");
      }
    } catch (e) {
      toast.error(`Upload failed: ${(e as Error).message}`);
    } finally {
      setSyncing(false);
    }
  }
  const localPending = local ? pendingCount(getLocalSession(sessionId) ?? ({ serverId: null, setup: null, setupSynced: true, timings: [], events: [], sequences: [] } as never)) : 0;

  return (
    <div className="space-y-3">
      {local && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-primary/40 bg-primary/10 p-3 text-sm">
          <span>
            <strong>Saved on this device.</strong> Works with no internet — {localPending} item
            {localPending === 1 ? "" : "s"} will upload when you are back online.
          </span>
          <Button size="sm" disabled={syncing || !isOnline()} onClick={() => void syncNow()}>
            {syncing ? "Uploading…" : isOnline() ? "Upload now" : "Offline"}
          </Button>
        </div>
      )}
      {header}

      <Tabs value={mode} onValueChange={(v) => setMode(v as typeof mode)}>
        <TabsList>
          <TabsTrigger value="setup">Setup</TabsTrigger>
          <TabsTrigger value="tag">Tagging</TabsTrigger>
          <TabsTrigger value="report">Coach Report</TabsTrigger>
          <TabsTrigger value="results">Full Results</TabsTrigger>
        </TabsList>
      </Tabs>

      {mode === "setup" && (
        <LiveSetupPanel
          roster={roster}
          initial={setup}
          initialStyle={session?.playing_style ?? null}
          saving={setupM.isPending}
          onSave={(v) => setupM.mutate(v)}
        />
      )}

      {mode === "report" && (
        <LiveWindowReport
          events={events}
          sequences={sequences}
          playerName={playerName}
          opponent={session?.opponent}
          bookmarks={bookmarks}
          defaultWindow={period === "half_time" ? "first_half" : period === "full_time" ? "full_match" : "last10"}
        />
      )}

      {mode === "results" && (
        <LiveResultsDashboard
          events={serverEvents}
          sequences={sequences}
          playerLabel={playerLabel}
          playerName={playerName}
          defaultScope={period === "half_time" ? "first_half" : "full_match"}
        />
      )}

      {mode === "tag" && (
        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" variant={quickMode ? "default" : "outline"} onClick={() => setQuickMode(true)}>
            Quick mode (bench)
          </Button>
          <Button size="sm" variant={!quickMode ? "default" : "outline"} onClick={() => setQuickMode(false)}>
            Detailed mode
          </Button>
        </div>
      )}

      {mode === "tag" && quickMode && (
        <div className="space-y-3">
          <QuickBenchPad
            enabled={taggingAllowed}
            xi={xi}
            playerName={playerName}
            onSave={(v) => void commitQuick(v)}
            onBookmark={bookmarkNow}
          />
          {bookmarks.length > 0 && (
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm">★ Key moments ({bookmarks.length})</CardTitle>
              </CardHeader>
              <CardContent className="space-y-1.5 pb-3">
                {bookmarks.map((b) => (
                  <div key={b.id} className="flex items-center gap-2">
                    <Badge variant="outline" className="shrink-0 tabular-nums">
                      {b.minute}&apos;{String(b.second).padStart(2, "0")}
                    </Badge>
                    <Input
                      className="h-9 text-sm"
                      placeholder="What happened? (optional)"
                      defaultValue={b.note}
                      onBlur={(e) => {
                        updateBookmarkNote(sessionId, b.id, e.target.value);
                        setBookmarks(listBookmarks(sessionId));
                      }}
                    />
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => {
                        removeBookmark(sessionId, b.id);
                        setBookmarks(listBookmarks(sessionId));
                      }}
                    >
                      Remove
                    </Button>
                  </div>
                ))}
              </CardContent>
            </Card>
          )}
        </div>
      )}

      {mode === "tag" && !quickMode && (
        <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_360px]">
          <Card>
            <CardContent className="space-y-2 py-3">
              {!taggingAllowed && (
                <p className="rounded-md bg-muted p-2 text-xs">
                  Start a half to tag events — the clock is authoritative.
                </p>
              )}
              <LiveEventPitch
                positions={positions}
                events={events}
                pendingPoint={seqType ? stepPoint : point}
                sequencePoints={steps.map((s) => ({ x: s.x, y: s.y, label: s.label }))}
                onPick={
                  taggingAllowed
                    ? (p) => {
                        if (seqType) setStepPoint(p);
                        else setPoint(p);
                      }
                    : undefined
                }
              />
              <p className="text-xs text-muted-foreground">
                Click the pitch to set the event location, then choose the player. The player&apos;s
                formation position is never used as the event location.
              </p>
            </CardContent>
          </Card>

          <div className="space-y-3">
            {/* ---------------- sequence mode ---------------- */}
            {seqType ? (
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm">
                    {EVENT_TYPE_LABELS[seqType]} — pass {Math.max(1, steps.length)}
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-2">
                  <p className="text-xs font-semibold">
                    {steps.length > 0 ? steps.map((s) => s.label).join(" → ") : "No passes yet"}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {stepPoint
                      ? editIndex !== null
                        ? `Pick the player for node ${editIndex + 1}`
                        : steps.length === 0
                          ? "Who played the first pass from here?"
                          : "Who received the ball here? (this closes the pass and starts the next one)"
                      : steps.length === 0
                        ? "Click where the build-up started"
                        : "Click where that pass was received"}
                  </p>
                  <p className="text-[10px] text-muted-foreground">
                    Pass-by-pass: location → player → next location → receiver. Each receiver
                    automatically becomes the next passer, so keep clicking to extend the route.
                  </p>
                  <div className="grid grid-cols-3 gap-1.5">
                    {xi.map((p) => (
                      <Button
                        key={p.code}
                        size="sm"
                        variant="secondary"
                        className="h-9 flex-col gap-0 px-1 text-[10px] leading-tight"
                        disabled={!stepPoint}
                        onClick={() => addStep(p.player_id)}
                        title={playerName(p.player_id)}
                      >
                        <span className="font-bold">{p.label}</span>
                        <span className="max-w-full truncate font-normal">
                          {playerName(p.player_id).split(" ")[0]}
                        </span>
                      </Button>
                    ))}
                  </div>

                  {steps.length > 0 && (
                    <div className="space-y-1">
                      {steps.map((s, i) => (
                        <div key={i} className="flex items-center justify-between text-xs">
                          <span>
                            {i + 1}. {s.label}{" "}
                            <span className="text-muted-foreground">
                              ({Math.round(s.x)},{Math.round(s.y)})
                            </span>
                          </span>
                          <span className="flex gap-1">
                            <Button
                              size="sm"
                              variant="ghost"
                              className="h-6 px-1.5 text-xs"
                              onClick={() => {
                                setEditIndex(i);
                                setStepPoint({ x: s.x, y: s.y, channel: channelFromY(s.y) });
                              }}
                            >
                              Change
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              className="h-6 px-1.5 text-xs"
                              onClick={() => setSteps((prev) => prev.filter((_, j) => j !== i))}
                            >
                              Remove
                            </Button>
                          </span>
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="flex gap-1.5">
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-8 text-xs"
                      disabled={steps.length === 0}
                      onClick={() => setSteps((prev) => prev.slice(0, -1))}
                    >
                      Undo last player
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-8 text-xs"
                      onClick={() => {
                        setSeqType(null);
                        setSteps([]);
                        setStepPoint(null);
                        setEditIndex(null);
                      }}
                    >
                      Cancel
                    </Button>
                  </div>

                  <Separator />
                  <p className="text-xs font-semibold">Finish with outcome</p>
                  <div className="flex flex-wrap gap-1.5">
                    {OUTCOMES_BY_TYPE[seqType].map((o) => (
                      <Button
                        key={o}
                        size="sm"
                        className="h-8 px-2 text-xs"
                        disabled={steps.length < 2}
                        onClick={() => void finishSequence(o)}
                      >
                        {OUTCOME_LABELS[o]}
                      </Button>
                    ))}
                  </div>
                  <Input
                    className="h-8 text-xs"
                    placeholder="Quick note (optional)"
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                  />
                </CardContent>
              </Card>
            ) : (
              /* ---------------- single event mode ---------------- */
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm">Tag an action</CardTitle>
                </CardHeader>
                <CardContent className="space-y-2">
                  <p className="text-xs text-muted-foreground">
                    {point
                      ? `Location set (${Math.round(point.x)},${Math.round(point.y)}) · ${CHANNEL_LABELS[point.channel]}`
                      : "Click the pitch to set the event location"}
                  </p>

                  <p className="text-[11px] font-bold uppercase tracking-wide text-muted-foreground">
                    Offensive
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {OFFENSIVE_TYPES.map((t) => (
                      <Button
                        key={t}
                        size="sm"
                        variant={eventType === t ? "default" : "outline"}
                        className="h-8 px-2 text-xs"
                        disabled={!taggingAllowed || (!point && !SEQUENCE_TYPES.includes(t))}
                        onClick={() => {
                          if (SEQUENCE_TYPES.includes(t)) {
                            setSeqType(t);
                            setSteps([]);
                            setStepPoint(point);
                            resetSingle();
                          } else {
                            setEventType(t);
                          }
                        }}
                      >
                        {EVENT_TYPE_LABELS[t]}
                        {SEQUENCE_TYPES.includes(t) && " ▸"}
                      </Button>
                    ))}
                  </div>

                  <p className="text-[11px] font-bold uppercase tracking-wide text-muted-foreground">
                    Defensive
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {DEFENSIVE_TYPES.map((t) => (
                      <Button
                        key={t}
                        size="sm"
                        variant={eventType === t ? "default" : "outline"}
                        className="h-8 px-2 text-xs"
                        disabled={!taggingAllowed || !point}
                        onClick={() => setEventType(t)}
                      >
                        {EVENT_TYPE_LABELS[t]}
                      </Button>
                    ))}
                  </div>

                  {eventType && (
                    <>
                      <Separator />
                      <p className="text-xs font-semibold">
                        {EVENT_TYPE_LABELS[eventType]} — player (optional)
                      </p>
                      <div className="grid grid-cols-3 gap-1.5">
                        {xi.map((p) => (
                          <Button
                            key={p.code}
                            size="sm"
                            variant={eventPlayerId === p.player_id ? "default" : "secondary"}
                            className="h-8 px-1 text-[10px]"
                            onClick={() =>
                              setEventPlayerId((prev) =>
                                prev === p.player_id ? null : p.player_id,
                              )
                            }
                          >
                            {p.label}
                          </Button>
                        ))}
                      </div>
                      <p className="text-xs font-semibold">Outcome</p>
                      <div className="flex flex-wrap gap-1.5">
                        {OUTCOMES_BY_TYPE[eventType].map((o) => (
                          <Button
                            key={o}
                            size="sm"
                            variant="secondary"
                            className="h-8 px-2 text-xs"
                            onClick={() => void commitSingle(o)}
                          >
                            {OUTCOME_LABELS[o]}
                          </Button>
                        ))}
                      </div>
                      <Input
                        className="h-8 text-xs"
                        placeholder="Quick note (optional)"
                        value={note}
                        onChange={(e) => setNote(e.target.value)}
                      />
                      <Button
                        size="sm"
                        variant="ghost"
                        className="h-8 text-xs"
                        onClick={resetSingle}
                      >
                        Cancel
                      </Button>
                    </>
                  )}
                </CardContent>
              </Card>
            )}

            {/* ---------------- recent items ---------------- */}
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm">Recent</CardTitle>
              </CardHeader>
              <CardContent className="max-h-72 space-y-1 overflow-auto">
                {sequences
                  .slice()
                  .reverse()
                  .slice(0, 6)
                  .map((s) => (
                    <div key={s.id} className="flex items-center justify-between gap-2 text-xs">
                      <span className="truncate">
                        <span className="font-mono">{s.minute}&apos;</span>{" "}
                        {[
                          ...s.steps.map((st) => playerLabel(st.player_id)),
                          playerLabel(s.steps[s.steps.length - 1]?.receiver_player_id ?? null),
                        ].join(" → ")}{" "}
                        · {s.outcome ? OUTCOME_LABELS[s.outcome] : "—"}
                      </span>
                      <Button
                        size="sm"
                        variant="ghost"
                        className="h-6 px-1.5 text-xs"
                        onClick={() => deleteSeqM.mutate(s.id)}
                      >
                        Delete
                      </Button>
                    </div>
                  ))}
                {events
                  .slice()
                  .reverse()
                  .slice(0, 10)
                  .map((e) => (
                    <div key={e.id} className="flex items-center justify-between gap-2 text-xs">
                      <span className={cn("truncate", e.id.startsWith("pending-") && "italic")}>
                        <span className="font-mono">{e.minute}&apos;</span>{" "}
                        {EVENT_TYPE_LABELS[e.event_type]} ·{" "}
                        {e.outcome ? OUTCOME_LABELS[e.outcome] : "—"}
                        {e.player_id ? ` · ${playerLabel(e.player_id)}` : ""}
                        {e.id.startsWith("pending-") && " · pending"}
                      </span>
                      {!e.id.startsWith("pending-") && (
                        <Button
                          size="sm"
                          variant="ghost"
                          className="h-6 px-1.5 text-xs"
                          onClick={() => deleteEventM.mutate(e.id)}
                        >
                          Delete
                        </Button>
                      )}
                    </div>
                  ))}
                {events.length === 0 && sequences.length === 0 && (
                  <p className="text-xs text-muted-foreground">Nothing tagged yet.</p>
                )}
              </CardContent>
            </Card>
          </div>
        </div>
      )}
    </div>
  );
}
