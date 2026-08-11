import { useCallback, useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Separator } from "@/components/ui/separator";
import { LivePitch, type LivePoint } from "@/components/matches/live/live-pitch";
import { LiveSetupPanel } from "@/components/matches/live/live-setup-panel";
import { useLiveClock } from "@/components/matches/live/use-live-clock";
import {
  bufferSize,
  flushBuffer,
  newClientEventId,
  sendWithRetry,
} from "@/components/matches/live/live-buffer";
import {
  createLiveEvent,
  deleteLiveEvent,
  getLiveAnalysis,
  saveLiveSetup,
  saveLiveTiming,
  type LiveEventInput,
} from "@/lib/matches/live-analysis.functions";
import {
  CHANNEL_LABELS,
  DEFENSIVE_TYPES,
  EVENT_TYPE_LABELS,
  OFFENSIVE_TYPES,
  OUTCOMES_BY_TYPE,
  OUTCOME_LABELS,
  canStartPeriod,
  clockToMinuteSecond,
  formatClock,
  phaseOfType,
  type LiveChannel,
  type LiveEventRow,
  type LiveEventType,
  type LiveOutcome,
  type LivePeriod,
  type LiveSetupPosition,
} from "@/lib/matches/live-analysis.shared";
import type { RosterPlayer } from "@/components/matches/squad-picker";
import { cn } from "@/lib/utils";

const qkLive = (matchId: string) => ["matches", "live-analysis", matchId] as const;

export function LiveAnalysisWorkspace({
  matchId,
  opponent,
  roster,
}: {
  matchId: string;
  opponent: string;
  roster: RosterPlayer[];
}) {
  const qc = useQueryClient();
  const clock = useLiveClock(matchId);
  const [mode, setMode] = useState<"setup" | "tag">("tag");
  const [pending, setPending] = useState<(LivePoint & { channel: LiveChannel }) | null>(null);
  const [pendingType, setPendingType] = useState<LiveEventType | null>(null);
  const [selectedPlayerId, setSelectedPlayerId] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [queued, setQueued] = useState(0);

  const liveQ = useQuery({
    queryKey: qkLive(matchId),
    queryFn: () => getLiveAnalysis({ data: { matchId } }),
    staleTime: 0,
  });

  const session = liveQ.data?.session ?? null;
  const setup = liveQ.data?.setup ?? null;
  const events = (liveQ.data?.events ?? []) as LiveEventRow[];
  const positions = (setup?.positions ?? []) as LiveSetupPosition[];
  const hasSetup = positions.length > 0;

  useEffect(() => {
    if (!liveQ.data) return;
    if (!hasSetup) setMode("setup");
  }, [liveQ.data, hasSetup]);

  useEffect(() => {
    if (session?.current_period) clock.syncPeriod(session.current_period);
  }, [session?.current_period, clock]);

  const refreshQueued = useCallback(() => setQueued(bufferSize(matchId)), [matchId]);
  useEffect(refreshQueued, [refreshQueued, events.length]);

  const sendEvent = useCallback(
    (input: LiveEventInput) => createLiveEvent({ data: input }),
    [],
  );

  // Replay buffered events when the browser comes back online.
  useEffect(() => {
    function onOnline() {
      void flushBuffer(matchId, sendEvent).then((n) => {
        refreshQueued();
        if (n > 0) {
          toast.success(`${n} buffered event${n === 1 ? "" : "s"} synced`);
          void qc.invalidateQueries({ queryKey: qkLive(matchId) });
        }
      });
    }
    window.addEventListener("online", onOnline);
    return () => window.removeEventListener("online", onOnline);
  }, [matchId, qc, sendEvent, refreshQueued]);

  const setupM = useMutation({
    mutationFn: (v: Parameters<typeof saveLiveSetup>[0] extends never ? never : {
      formation: string;
      tacticalApproach: string;
      playingStyle: string;
      positions: LiveSetupPosition[];
    }) => saveLiveSetup({ data: { matchId, ...v } }),
    onSuccess: () => {
      toast.success("Setup saved");
      setMode("tag");
      void qc.invalidateQueries({ queryKey: qkLive(matchId) });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const timingM = useMutation({
    mutationFn: (v: { period: LivePeriod; action: "start" | "end"; nextPeriod: LivePeriod }) =>
      saveLiveTiming({
        data: {
          matchId,
          period: v.period,
          action: v.action,
          clockMs: clock.currentMs(),
          nextPeriod: v.nextPeriod,
        },
      }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: qkLive(matchId) }),
    onError: (e: Error) => toast.error(e.message),
  });

  const deleteM = useMutation({
    mutationFn: (id: string) => deleteLiveEvent({ data: { id } }),
    onSuccess: () => {
      toast.success("Event deleted");
      void qc.invalidateQueries({ queryKey: qkLive(matchId) });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const period = clock.state.period;
  const clockMs = clock.currentMs();
  const playerName = useCallback(
    (id: string | null) => (id ? (roster.find((r) => r.id === id)?.full_name ?? "—") : null),
    [roster],
  );

  const periodEvents = useMemo(() => events.filter((e) => e.period === period), [events, period]);
  const counts = useMemo(() => {
    const off = events.filter((e) => e.phase === "offensive").length;
    return { total: events.length, offensive: off, defensive: events.length - off };
  }, [events]);

  async function commit(outcome: LiveOutcome) {
    if (!pending || !pendingType) return;
    const { minute, second } = clockToMinuteSecond(clockMs, period);
    const input: LiveEventInput = {
      matchId,
      clientEventId: newClientEventId(),
      phase: phaseOfType(pendingType),
      eventType: pendingType,
      outcome,
      channel: pending.channel,
      period,
      clockMs,
      minute,
      second,
      x: pending.x,
      y: pending.y,
      playerId: selectedPlayerId,
      note: note.trim() || null,
    };
    setPending(null);
    setPendingType(null);
    setNote("");
    const ok = await sendWithRetry(sendEvent, input);
    refreshQueued();
    if (ok) {
      toast.success(`${EVENT_TYPE_LABELS[input.eventType]} · ${OUTCOME_LABELS[outcome]}`);
      void qc.invalidateQueries({ queryKey: qkLive(matchId) });
    } else {
      toast.warning("Saved offline — will sync when the connection returns");
    }
  }

  if (liveQ.isLoading) {
    return <div className="p-6 text-sm text-muted-foreground">Loading live analysis…</div>;
  }

  if (mode === "setup") {
    return (
      <div className="space-y-3">
        <Header
          opponent={opponent}
          period={period}
          clockMs={clockMs}
          counts={counts}
          queued={queued}
          right={
            hasSetup ? (
              <Button size="sm" variant="outline" onClick={() => setMode("tag")}>
                Back to tagging
              </Button>
            ) : null
          }
        />
        <LiveSetupPanel
          roster={roster}
          initial={setup}
          initialStyle={session?.playing_style ?? null}
          saving={setupM.isPending}
          onSave={(v) => setupM.mutate(v)}
        />
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <Header
        opponent={opponent}
        period={period}
        clockMs={clockMs}
        counts={counts}
        queued={queued}
        right={
          <Button size="sm" variant="outline" onClick={() => setMode("setup")}>
            Setup
          </Button>
        }
      />

      {/* Clock controls */}
      <Card>
        <CardContent className="flex flex-wrap items-center gap-2 py-3">
          <span className="mr-1 font-mono text-lg font-bold tabular-nums">
            {formatClock(clockMs, period)}
          </span>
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
          <Separator orientation="vertical" className="mx-1 h-6" />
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

      <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_340px]">
        <Card>
          <CardContent className="space-y-2 py-3">
            <p className="text-xs text-muted-foreground">
              {pending
                ? pendingType
                  ? "Pick the outcome."
                  : "Pick Offensive or Defensive."
                : "Click the pitch where it happened. Selecting a player is optional."}
            </p>
            <LivePitch
              positions={positions}
              events={periodEvents}
              pendingPoint={pending}
              selectedPlayerId={selectedPlayerId}
              onPick={(p) => {
                setPending(p);
                setPendingType(null);
              }}
              onPlayerClick={(id) => setSelectedPlayerId((cur) => (cur === id ? null : id))}
            />
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="text-muted-foreground">Player:</span>
              <Badge variant={selectedPlayerId ? "default" : "secondary"}>
                {playerName(selectedPlayerId) ?? "none"}
              </Badge>
              {selectedPlayerId && (
                <Button
                  size="sm"
                  variant="ghost"
                  className="h-6 px-2"
                  onClick={() => setSelectedPlayerId(null)}
                >
                  Clear
                </Button>
              )}
              {pending && (
                <span className="text-muted-foreground">
                  Location {pending.x}, {pending.y} · {CHANNEL_LABELS[pending.channel]}
                </span>
              )}
            </div>
          </CardContent>
        </Card>

        <div className="space-y-3">
          {/* Fast tagging */}
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm">Tag</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              {!pending && (
                <p className="text-xs text-muted-foreground">
                  Click the pitch first — the clicked point is the event location.
                </p>
              )}
              {pending && !pendingType && (
                <div className="space-y-2">
                  <div>
                    <p className="mb-1 text-[11px] font-semibold uppercase text-sky-500">
                      Offensive
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {OFFENSIVE_TYPES.map((t) => (
                        <Button
                          key={t}
                          size="sm"
                          variant="outline"
                          className="h-8 px-2 text-xs"
                          onClick={() => setPendingType(t)}
                        >
                          {EVENT_TYPE_LABELS[t]}
                        </Button>
                      ))}
                    </div>
                  </div>
                  <div>
                    <p className="mb-1 text-[11px] font-semibold uppercase text-orange-500">
                      Defensive
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {DEFENSIVE_TYPES.map((t) => (
                        <Button
                          key={t}
                          size="sm"
                          variant="outline"
                          className="h-8 px-2 text-xs"
                          onClick={() => setPendingType(t)}
                        >
                          {EVENT_TYPE_LABELS[t]}
                        </Button>
                      ))}
                    </div>
                  </div>
                </div>
              )}
              {pending && pendingType && (
                <div className="space-y-2">
                  <p className="text-xs font-semibold">{EVENT_TYPE_LABELS[pendingType]}</p>
                  <div className="flex flex-wrap gap-1.5">
                    {OUTCOMES_BY_TYPE[pendingType].map((o) => (
                      <Button
                        key={o}
                        size="sm"
                        className="h-8 px-2 text-xs"
                        variant="secondary"
                        onClick={() => void commit(o)}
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
                </div>
              )}
              {pending && (
                <Button
                  size="sm"
                  variant="ghost"
                  className="h-7 px-2 text-xs"
                  onClick={() => {
                    setPending(null);
                    setPendingType(null);
                  }}
                >
                  Cancel
                </Button>
              )}
            </CardContent>
          </Card>

          {/* Event list */}
          <Card>
            <CardHeader className="flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm">Events ({periodEvents.length})</CardTitle>
              {periodEvents.length > 0 && (
                <Button
                  size="sm"
                  variant="ghost"
                  className="h-7 px-2 text-xs"
                  disabled={deleteM.isPending}
                  onClick={() => {
                    const last = periodEvents[periodEvents.length - 1];
                    if (last) deleteM.mutate(last.id);
                  }}
                >
                  Undo last
                </Button>
              )}
            </CardHeader>
            <CardContent className="max-h-80 space-y-1 overflow-y-auto">
              {periodEvents.length === 0 && (
                <p className="text-xs text-muted-foreground">No events in this period yet.</p>
              )}
              {[...periodEvents].reverse().map((ev) => (
                <div
                  key={ev.id}
                  className="flex items-center gap-2 rounded border px-2 py-1 text-xs"
                >
                  <span
                    className={cn(
                      "h-2 w-2 rounded-full",
                      ev.phase === "offensive" ? "bg-sky-400" : "bg-orange-400",
                    )}
                  />
                  <span className="font-mono tabular-nums">{ev.minute}'</span>
                  <span className="truncate font-medium">{EVENT_TYPE_LABELS[ev.event_type]}</span>
                  <span className="truncate text-muted-foreground">
                    {ev.outcome ? OUTCOME_LABELS[ev.outcome] : "—"}
                  </span>
                  <span className="ml-auto truncate text-muted-foreground">
                    {playerName(ev.player_id) ?? ""}
                  </span>
                  <Button
                    size="sm"
                    variant="ghost"
                    className="h-6 shrink-0 px-1.5 text-[10px]"
                    onClick={() => deleteM.mutate(ev.id)}
                  >
                    Delete
                  </Button>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}

function Header({
  opponent,
  period,
  clockMs,
  counts,
  queued,
  right,
}: {
  opponent: string;
  period: LivePeriod;
  clockMs: number;
  counts: { total: number; offensive: number; defensive: number };
  queued: number;
  right?: React.ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <h1 className="text-lg font-semibold">Live Game Analysis · vs {opponent}</h1>
      <Badge variant="secondary">{period.replace("_", " ")}</Badge>
      <Badge variant="outline" className="font-mono tabular-nums">
        {formatClock(clockMs, period)}
      </Badge>
      <Badge variant="outline">{counts.total} events</Badge>
      <Badge variant="outline" className="text-sky-600">
        {counts.offensive} off
      </Badge>
      <Badge variant="outline" className="text-orange-600">
        {counts.defensive} def
      </Badge>
      {queued > 0 && <Badge variant="destructive">{queued} pending sync</Badge>}
      <div className="ml-auto">{right}</div>
    </div>
  );
}
