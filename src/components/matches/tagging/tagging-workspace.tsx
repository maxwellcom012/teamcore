import { readGoalPlacement } from "@/lib/matches/goal-placement";
import { hasSaveShotOrigin, saveGeometryMetadata, taggingEventDef } from "@/lib/matches/save-geometry";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Eye, EyeOff, Filter, Square } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { PageHeader } from "@/components/common/page-header";
import { MatchClock } from "./match-clock";
import { EventPalette } from "./event-palette";
import { PitchCanvas } from "./pitch-canvas";
import { PlayerSelector } from "./player-selector";
import { EventDetailsForm, defaultOutcome } from "./event-details-form";
import { SequenceReview, type ReviewedEvent } from "./sequence-review";
import { HalfQualityChecklist } from "./half-quality-checklist";
import { receiverRequired, findByJersey } from "@/lib/matches/receiver-requirement";
import {
  bodyPartRequired,
  defaultSetPiece,
  setPieceRequired,
} from "@/lib/matches/shot-context-requirement";
import { PossessionPanel } from "./possession-panel";
import { blockingIssues, validateTagging } from "@/lib/matches/tagging-validation";
import { isTypingTarget } from "@/lib/matches/tagging-shortcuts";
import { cn } from "@/lib/utils";

import { EventTimeline } from "./event-timeline";
import { readLocal, useTaggingStore } from "./tagging-store";
import {
  EVENT_DEF_MAP,
  POSSESSION_PHASE_MAP,
  type PossessionPhase,
} from "@/lib/matches/event-schema";
import { suggestPossessionChange } from "@/lib/matches/possession-engine";
import {
  EMPTY_CONCEDED_META,
  readConcededMeta,
  writeConcededMeta,
} from "@/lib/matches/conceded-goal";
import { channelOfY } from "@/components/matches/maps/map-engine/channels";
import type { RosterPlayer } from "@/components/matches/squad-picker";
import {
  createEvent,
  deleteEvent,
  endPossession,
  listEvents,
  listPossessions,
  startPossession,
  updateEvent,
  updatePossession,
  type SquadRow,
} from "@/lib/matches.functions";
import { qk } from "@/lib/query-keys";
import { useMatchEventConfig } from "@/hooks/use-match-event-config";
import { MatchStatusBadge } from "@/components/matches/match-status-badge";
import { PitchEventsOverlay } from "./pitch-events-overlay";
import { EventHistoryDialog } from "./event-history-dialog";
import type { OverlayEvent } from "./event-selection";
import { useWorkspaceStore } from "./workspace-store";
import { applyWorkspace } from "./event-filters";
import { WorkspacePanel } from "./workspace-panel";
import { FocusModeBar } from "./focus-mode-bar";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AttackDirectionToggle } from "@/components/matches/maps/center/attack-direction-toggle";
import {
  resolveOrientationDetail,
  ORIENTED_PERIODS,
  type AttackDirection,
  type AttackDirectionMap,
} from "@/components/matches/maps/map-engine/orient-events";
import { getMatch } from "@/lib/matches.functions";
import { useVideoStore } from "./video/use-video-store";
import {
  nextBallCarrier,
  needsSequenceReceiver,
  preserveSequenceStart,
} from "@/lib/matches/sequence-tagging-chain";
import { VideoPlayerWidget } from "./video/video-player-widget";
import { absoluteClockMs, type VideoStamp } from "@/lib/matches/video-sync";
import {
  SEEK_STEP_MS,
  floorToMinuteSecond,
  resolveTaggingTime,
  videoMsToElapsedMs,
  type TaggingTime,
} from "@/lib/matches/tagging-time";

import {
  ClipPlayerProvider,
  useClipPlayer,
} from "@/components/matches/maps/video/clip-player-provider";
import {
  enqueueEvent,
  flushOutbox,
  readOutbox,
} from "@/lib/matches/event-outbox";
import { useLayoutStore } from "./layout/use-layout-store";
import { WorkspaceCanvas } from "./layout/workspace-canvas";
import { LayoutToolbar } from "./layout/layout-toolbar";
import { useEventSelection } from "./use-event-selection";
import { usePitchDisplayState } from "./use-pitch-display-state";
import { useSequenceChain } from "./use-sequence-chain";
import { SequenceChoiceDialog } from "./sequence-choice-dialog";
import { SubstitutionDialog } from "./substitution-dialog";
import { deriveOnPitchLineup } from "@/lib/matches/on-pitch-lineup";


interface TaggingWorkspaceProps {
  matchId: string;
  opponent: string;
  status: string;
  formationKey: string;
  squad: SquadRow[];
  roster: RosterPlayer[];
}

/**
 * The tagging workspace shares ONE clip player with the Visualization Center,
 * so previewing a tagged event uses the same resolver, padding and overlay.
 */
export function TaggingWorkspace(props: TaggingWorkspaceProps) {
  const qcRoster = useMemo(
    () => new Map(props.roster.map((r) => [r.id, r])),
    [props.roster],
  );
  const qc = useQueryClient();
  const updateTimeM = useMutation({
    mutationFn: (v: { id: string; patch: Record<string, unknown> }) => updateEvent({ data: v }),
    retry: 2,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: qk.matches.events(props.matchId) });
      // Score is trigger-owned: refresh the match row so the header follows.
      qc.invalidateQueries({ queryKey: qk.matches.detail(props.matchId) });
      toast.success("Event timestamp corrected", { duration: 1500 });
    },

    onError: (e: Error) => toast.error(e.message ?? "Could not update the event timestamp"),
  });
  return (
    <ClipPlayerProvider
      matchId={props.matchId}
      roster={qcRoster}
      onUpdateEventTime={(eventId, patch) => updateTimeM.mutate({ id: eventId, patch })}
    >
      <TaggingWorkspaceInner {...props} />
    </ClipPlayerProvider>
  );
}

function TaggingWorkspaceInner({
  matchId,
  opponent,
  status,
  formationKey,
  squad,
  roster,
}: TaggingWorkspaceProps) {
  const qc = useQueryClient();
  // Hydrate the event registry from the Match Analysis settings before the
  // palette / hotkeys / filters read it.
  useMatchEventConfig();
  // Draft state (clock, undo stack, current possession) is restored silently —
  // the analyst is never interrupted by a "resume session?" prompt.
  const cached = readLocal(matchId);
  const clips = useClipPlayer();
  const [queuedCount, setQueuedCount] = useState(() => readOutbox(matchId).length);
  const [sequenceChoiceType, setSequenceChoiceType] = useState<string | null>(null);
  const [substitutionOpen, setSubstitutionOpen] = useState(false);
  const [editUnlocked, setEditUnlocked] = useState(false);
  const store = useTaggingStore(matchId, cached ?? undefined);
  const { state, elapsedMs, minute, second } = store;

  // Visualization selection state — hovered/selected event id shared between
  // the pitch overlay and the timeline. Editing id tracks whether the current
  // `pending` form is editing an existing event instead of creating one.
  const {
    hoveredEventId,
    setHoveredEventId,
    selectedEventId,
    setSelectedEventId,
    editingEventId,
    setEditingEventId,
    editingEventIdRef,
  } = useEventSelection();



  const eventsQ = useQuery({
    queryKey: qk.matches.events(matchId),
    queryFn: () => listEvents({ data: { matchId } }),
  });
  const possQ = useQuery({
    queryKey: qk.matches.possessions(matchId),
    queryFn: () => listPossessions({ data: { matchId } }),
  });

  const events = (eventsQ.data ?? []) as OverlayEvent[];
  const onPitch = useMemo(() => deriveOnPitchLineup(squad, events), [squad, events]);
  const possessions = (possQ.data ?? []) as Array<{
    id: string;
    team: string;
    metadata: { phase?: string } | null;
    end_minute: number | null;
  }>;

  const possessionsIndexed = useMemo(
    () =>
      possessions.map((p, i) => ({
        id: p.id,
        team: p.team,
        phase: (p.metadata?.phase as string) ?? "build_up",
        index: i + 1,
      })),
    [possessions],
  );
  const currentPoss = possessionsIndexed.find((p) => p.id === state.currentPossessionId) ?? null;
  const currentPossEventCount = events.filter(
    (e) => e.possession_id === state.currentPossessionId,
  ).length;

  // Workspace store — layers, filters, focus, selection, bookmarks, notes, presets.
  const ws = useWorkspaceStore(matchId);
  // Widget grid layout (drag / resize / hide), persisted per analyst per match.
  const layout = useLayoutStore(matchId);

  // Video source + playback for the half currently on the clock. Each half has
  // its own file/URL; the store keeps them separate and never reuses one half's
  // video for another.
  const video = useVideoStore(matchId, state.clock.period);

  // ---------------------------------------------------------------------------
  // SINGLE SOURCE OF TRUTH FOR MATCH TIME
  // While a video is attached and ready for the half on the clock, the media
  // element owns the time: the header clock is a read-only mirror and every
  // event timestamp is derived from video.currentTime. Without a video the
  // manual workspace clock is used exactly as before.
  // ---------------------------------------------------------------------------
  const videoDriven = !!video.playbackUrl && !!video.source;
  const currentTaggingTime = useCallback(
    (): TaggingTime =>
      resolveTaggingTime({
        period: state.clock.period,
        videoMs: videoDriven ? video.readCurrentMs() : null,
        clockOffsetMs: video.clockOffsetMs,
        videoSourceId: video.source?.id ?? null,
        videoDurationMs: video.playback.durationMs ?? video.source?.duration_ms ?? null,
        manualElapsedMs: store.elapsedMs,
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [videoDriven, video, state.clock.period, store.elapsedMs],
  );
  /** Header display: mirrors the video position when a video is attached. */
  const displayElapsedMs = videoDriven
    ? videoMsToElapsedMs(video.playback.currentMs, video.clockOffsetMs, state.clock.period)
    : store.elapsedMs;
  // A running manual clock must never race the video.
  useEffect(() => {
    if (videoDriven && state.clock.running) store.pauseClock();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [videoDriven, state.clock.running]);

  // Timestamp snapshot taken the instant a tag STARTS, the guided sequence
  // chain and the shirt-number buffer all live in one hook.
  // Sequence mode (Phase 7.10): a guided chain of connected own actions. It adds
  // NO new data model — every action is saved by the normal commit path. The
  // mode only decides which tag opens next and prefills the receiver as the
  // next actor, so a build-up of several passes is tagged without re-selecting
  // the event type and player every time.
  const {
    seqMode,
    setSeqMode,
    chain,
    setChain,
    videoGuardMs,
    tagStampRef,
    jerseyRef,
  } = useSequenceChain();




  /** Single entry point for starting a tag: snapshot first, then open the form. */
  const beginEvent = useCallback(
    (type: string) => {
      const continuing = seqMode && chain && !chain.closed;
      const continuation = continuing
        ? preserveSequenceStart({
            playerId: state.pending?.playerId ?? chain.lastPlayerId,
            xStart: state.pending?.xStart ?? chain.lastPoint?.x,
            yStart: state.pending?.yStart ?? chain.lastPoint?.y,
            videoStartMs: state.pending?.videoStartMs ?? chain.previousVideoEndMs,
          })
        : {};
      if (seqMode && chain?.closed) setChain(null);
      // Snapshot the AUTHORITATIVE time the instant the tag starts (live media
      // clock when a video is attached), so filling the form never shifts it.
      const t = currentTaggingTime();
      tagStampRef.current = {
        stamp:
          t.source === "video" && t.videoSourceId
            ? {
                sourceId: t.videoSourceId,
                videoMs: t.videoMs as number,
                durationMs: t.videoDurationMs,
              }
            : video.captureStamp(),
        period: t.period,
        elapsedMs: t.elapsedMs,
        minute: t.minute,
        second: t.second,
      };
      store.startEvent(type as never);
      // Automatic timing: the moment the tag opens IS the moment of the action.
      // No manual step. The end moment is captured automatically on save.
      const live = videoDriven ? video.readCurrentMs() : null;
      const liveMs = live != null ? Math.max(0, Math.round(live)) : null;
      // Inside a guided chain the receipt of the previous pass is the earliest
      // possible start. But when the analyst has moved the video forward to the
      // next action (the normal paused-tagging flow), that live position is the
      // real moment — never travel backwards, never freeze on a stale boundary.
      const chainedStart =
        liveMs != null && continuation.videoStartMs != null
          ? Math.max(liveMs, continuation.videoStartMs)
          : (liveMs ?? continuation.videoStartMs ?? null);

      store.updatePending({
        outcome: defaultOutcome(type),
        playerId: continuing ? continuation.playerId : state.selectedPlayerId,
        xStart: continuation.xStart,
        yStart: continuation.yStart,
        videoStartMs: continuing ? chainedStart : liveMs,
        videoEndMs: null,
      });

    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [
      video,
      videoDriven,
      state.clock.period,
      state.selectedPlayerId,
      state.pending,
      seqMode,
      chain,
      currentTaggingTime,
    ],
  );

  const requestEvent = useCallback(
    (type: string) => {
      if (type === "pass" && !seqMode && !chain) {
        setSequenceChoiceType(type);
        return;
      }
      beginEvent(type);
    },
    [beginEvent, chain, seqMode],
  );

  /** Explicit marks — always the live media position, never a derived value. */
  const markVideoStart = useCallback(() => {
    const ms = video.readCurrentMs();
    if (ms == null) {
      toast.error("Attach the match video first");
      return;
    }
    store.updatePending({ videoStartMs: Math.max(0, Math.round(ms)) });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [video]);
  const markVideoEnd = useCallback(() => {
    const ms = video.readCurrentMs();
    if (ms == null) {
      toast.error("Attach the match video first");
      return;
    }
    store.updatePending({ videoEndMs: Math.max(0, Math.round(ms)) });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [video]);


  const rosterMap = useMemo(() => new Map(roster.map((r) => [r.id, r])), [roster]);

  // Period isolation: while tagging the second half the analyst must not see
  // first-half events overlapping the pitch or the timeline. On by default.
  const {
    periodLock,
    setPeriodLock,
    tagsVisible,
    setTagsVisible,
    dimOld,
    setDimOld,
    directionOverride,
    setDirectionOverride,
  } = usePitchDisplayState();

  const periodEvents = useMemo(
    () => (periodLock ? events.filter((e) => e.period === state.clock.period) : events),
    [events, periodLock, state.clock.period],
  );
  const PERIOD_LABELS: Record<string, string> = {
    first_half: "1st",
    second_half: "2nd",
    extra_time_first: "ET1",
    extra_time_second: "ET2",
    penalties: "PENS",
    pre_match: "PRE",
    half_time: "HT",
    full_time: "FT",
  };
  const periodCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const e of events) {
      const p = (e.period ?? "unknown") as string;
      counts.set(p, (counts.get(p) ?? 0) + 1);
    }

    counts.set(state.clock.period, counts.get(state.clock.period) ?? 0);
    const order = [
      "first_half",
      "second_half",
      "extra_time_first",
      "extra_time_second",
      "penalties",
    ];
    return [...counts.entries()]
      .sort((a, b) => order.indexOf(a[0] ?? "") - order.indexOf(b[0] ?? ""))
      .map(([period, count]) => ({ period, count, label: PERIOD_LABELS[period] ?? period }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [events, state.clock.period]);
  const hiddenByPeriod = periodLock ? events.length - periodEvents.length : 0;

  const filteredEvents = useMemo(
    () => applyWorkspace(periodEvents, ws.state, rosterMap),
    [periodEvents, ws.state, rosterMap],
  );
  const hiddenByWorkspace = periodEvents.length - filteredEvents.length;

  // Attacking direction of the period on the clock. Tagging stays on raw video
  // coordinates; this only records which way we attacked so maps orient right.
  const matchQ = useQuery({
    queryKey: qk.matches.detail(matchId),
    queryFn: () => getMatch({ data: { id: matchId } }),
  });
  const storedDirection = ((matchQ.data as unknown as Record<string, unknown> | undefined)?.[
    "attack_direction"
  ] ?? null) as AttackDirectionMap | null;
  
  const direction = directionOverride ?? storedDirection ?? {};
  const resolvedDirection = useMemo(() => {
    const detail = resolveOrientationDetail(events, direction);
    const out = new Map<string, AttackDirection>();
    for (const [p, d] of detail) out.set(p, d.direction);
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [events, JSON.stringify(direction)]);
  // Every period that has tags, plus the one on the clock, so both halves can be
  // confirmed from one place — this is the only screen where direction is set.
  const directionPeriods = useMemo(() => {
    const present = new Set<string>(events.map((e) => e.period).filter(Boolean) as string[]);
    present.add(state.clock.period);
    return ORIENTED_PERIODS.filter((p) => present.has(p));
  }, [events, state.clock.period]);

  // Pitch clutter controls (display only): hide all markers or dim them so
  // the pitch stays readable while tagging.


  const overlayEvents = useMemo(
    // Hiding tags must remain available during a guided chain. The live chain
    // trail is rendered separately, so the analyst keeps its path and next
    // point without old markers blocking a new pitch selection.
    () => (tagsVisible ? filteredEvents : []),
    [tagsVisible, filteredEvents],
  );

  const bookmarksSet = useMemo(() => new Set(ws.state.bookmarks), [ws.state.bookmarks]);
  const multiSet = useMemo(() => new Set(ws.state.selection), [ws.state.selection]);
  const notedSet = useMemo(() => new Set(Object.keys(ws.state.notes)), [ws.state.notes]);

  // --- mutations ---
  const startPossM = useMutation({
    mutationFn: (v: { team: "own" | "opponent" | "contested"; phase: PossessionPhase }) =>
      startPossession({
        data: {
          match_id: matchId,
          team: v.team,
          period: state.clock.period,
          start_minute: minute,
          start_second: second,
          phase: v.phase,
        },
      }),
    onSuccess: (row) => {
      qc.invalidateQueries({ queryKey: qk.matches.possessions(matchId) });
      store.setPossession(
        row.id,
        row.team as never,
        ((row.metadata as { phase?: string })?.phase as PossessionPhase) ?? "build_up",
      );
    },
  });
  const endPossM = useMutation({
    mutationFn: (id: string) =>
      endPossession({ data: { id, end_minute: minute, end_second: second } }),
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.matches.possessions(matchId) }),
  });
  const updatePossM = useMutation({
    mutationFn: (v: {
      id: string;
      team?: "own" | "opponent" | "contested";
      phase?: PossessionPhase;
    }) => updatePossession({ data: v }),
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.matches.possessions(matchId) }),
  });

  const createM = useMutation({
    mutationFn: (input: Parameters<typeof createEvent>[0]["data"]) => createEvent({ data: input }),
    // Tagging is live work: retry transient network failures before giving up.
    retry: 3,
    retryDelay: (attempt) => Math.min(2000, 400 * 2 ** attempt),
    onSuccess: (row, vars) => {
      qc.invalidateQueries({ queryKey: qk.matches.events(matchId) });
      qc.invalidateQueries({ queryKey: qk.matches.detail(matchId) });

      store.pushUndo((row as { id: string }).id);
      const def = EVENT_DEF_MAP[vars.event_type];
      toast.success(`${def?.label ?? vars.event_type} saved`, { duration: 1500 });
      // Intelligent next-actor suggestion: after a completed pass, pre-select the receiver.
      if (def?.needsReceiver && vars.outcome === "successful" && vars.related_player_id) {
        store.selectPlayer(vars.related_player_id);
      }
    },
    onError: (e: Error, vars) => {
      // Autosave never drops a tag: queue it with its frozen timestamps and
      // flush automatically once the connection is back.
      enqueueEvent(matchId, vars as unknown as Record<string, unknown>);
      setQueuedCount(readOutbox(matchId).length);
      toast.warning("Saved offline", {
        description: `${e.message ?? "Network error"} — the tag is queued and will sync automatically.`,
      });
    },
  });
  const updateEventM = useMutation({
    mutationFn: (v: { id: string; patch: Record<string, unknown> }) => updateEvent({ data: v }),
    retry: 2,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: qk.matches.events(matchId) });
      qc.invalidateQueries({ queryKey: qk.matches.detail(matchId) });
      toast.success("Event updated", { duration: 1200 });
    },
    onError: (e: Error) => toast.error(e.message ?? "Failed to update event"),
  });
  const deleteM = useMutation({
    mutationFn: (id: string) => deleteEvent({ data: { id } }),
    retry: 2,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: qk.matches.events(matchId) });
      qc.invalidateQueries({ queryKey: qk.matches.detail(matchId) });
    },

    onError: (e: Error) => toast.error(e.message ?? "Failed to delete event"),
  });
  const substitutionM = useMutation({
    mutationFn: async ({ outgoingId, incomingId }: { outgoingId: string; incomingId: string }) => {
      const time = currentTaggingTime();
      const live = videoDriven ? video.readCurrentMs() : null;
      const videoMs = live == null ? null : Math.max(0, Math.round(live));
      const pairId = crypto.randomUUID();
      const common = {
        match_id: matchId,
        outcome: "neutral",
        side: "own" as const,
        period: time.period,
        minute: time.minute,
        second: time.second,
        clock_ms: absoluteClockMs(time.period, time.elapsedMs),
        video_source_id: time.videoSourceId,
        video_start_ms: videoMs,
        video_end_ms: videoMs,
        video_duration_ms: time.videoDurationMs,
        possession_id: state.currentPossessionId,
        tags: [],
        metadata: { substitution_pair_id: pairId },
      };
      const payloads = [
        { ...common, event_type: "substitution_out", player_id: outgoingId, related_player_id: incomingId },
        { ...common, event_type: "substitution_in", player_id: incomingId, related_player_id: outgoingId },
      ];
      for (let index = 0; index < payloads.length; index += 1) {
        const payload = payloads[index];
        if (!payload) continue;
        try {
          await createEvent({ data: payload });
        } catch (error) {
          for (const unsent of payloads.slice(index)) enqueueEvent(matchId, unsent);
          throw error;
        }
      }
    },
    retry: false,
    onSuccess: () => {
      setSubstitutionOpen(false);
      qc.invalidateQueries({ queryKey: qk.matches.events(matchId) });
      toast.success("Substitution saved — participation minutes updated");
    },
    onError: (error: Error) => {
      setQueuedCount(readOutbox(matchId).length);
      toast.warning("Substitution queued offline", { description: error.message });
    },
  });

  // Aggregate per-player stats for hover cards / list badges.
  const playerStats = useMemo(() => {
    const m = new Map<
      string,
      { events: number; passes: number; recoveries: number; tackles: number; shots: number }
    >();
    const bump = (id: string | null, key: "passes" | "recoveries" | "tackles" | "shots" | null) => {
      if (!id) return;
      const s = m.get(id) ?? { events: 0, passes: 0, recoveries: 0, tackles: 0, shots: 0 };
      s.events += 1;
      if (key) s[key] += 1;
      m.set(id, s);
    };
    for (const ev of events) {
      let k: "passes" | "recoveries" | "tackles" | "shots" | null = null;
      if (ev.event_type === "pass" || ev.event_type === "cross" || ev.event_type === "long_ball")
        k = "passes";
      else if (ev.event_type === "recovery" || ev.event_type === "interception") k = "recoveries";
      else if (ev.event_type === "tackle") k = "tackles";
      else if (ev.event_type === "shot") k = "shots";
      bump(ev.player_id, k);
    }
    return m;
  }, [events]);

  // Auto-start first possession when first event begins.
  async function ensurePossession(actorSide: "own" | "opponent"): Promise<string> {
    if (state.currentPossessionId) return state.currentPossessionId;
    const res = await startPossM.mutateAsync({ team: actorSide, phase: "build_up" });
    return res.id;
  }

  // Fills the derived lane when the tagger left it on auto.
  function resolveConceded(p: { conceded?: typeof EMPTY_CONCEDED_META; yStart?: number | null }) {
    const meta = p.conceded ?? EMPTY_CONCEDED_META;
    if (meta.channel) return meta;
    return { ...meta, channel: p.yStart != null ? channelOfY(p.yStart).key : null };
  }

  async function commitPending() {
    const p = state.pending;
    if (!p) return;
    const def = taggingEventDef(p.eventType, p.saveShotOriginConfirmed);
    if (!def) return;
    // Automatic timing: fill any moment the analyst did not adjust by hand from
    // the live media position. The action's own end is "now" on the video.
    if (videoDriven) {
      const live = video.readCurrentMs();
      const autoStart =
        p.videoStartMs ?? (live != null ? Math.max(0, Math.round(live)) : null);
      const liveEnd = live != null ? Math.max(0, Math.round(live)) : null;
      const autoEnd =
        p.videoEndMs ??
        (liveEnd != null && autoStart != null ? Math.max(liveEnd, autoStart) : liveEnd);

      if (autoStart !== (p.videoStartMs ?? null) || autoEnd !== (p.videoEndMs ?? null)) {
        store.updatePending({ videoStartMs: autoStart, videoEndMs: autoEnd });
        p.videoStartMs = autoStart;
        p.videoEndMs = autoEnd;
      }
    }
    // One shared validator (Phase 7.7): the workspace and the details form agree
    // on what a tag still needs, and nothing is invented to fill a gap.
    const issues = validateTagging(
      {
        playerId: p.playerId,
        xStart: p.xStart,
        xEnd: p.xEnd,
        relatedPlayerId: p.relatedPlayerId,
        outcome: p.outcome ?? null,
        bodyPart: p.bodyPart ?? null,
        setPiece: p.setPiece ?? null,
        note: p.note ?? null,
        videoAttached: videoDriven,
        videoStartMs: p.videoStartMs ?? null,
        videoEndMs: p.videoEndMs ?? null,
        previousVideoEndMs: editingEventId ? null : videoGuardMs,


      },
      {
        needsPlayer: def.needsPlayer,
        needsStart: def.needsStart,
        needsEnd: def.needsEnd,
        needsReceiver: receiverRequired(p.eventType, seqMode, p.outcome ?? null),
        // New tags must carry the context the shooting analysis needs. Editing an
        // existing (historical) event never adds a requirement that was not
        // asked for when it was tagged.
        needsBodyPart: !editingEventId && bodyPartRequired(p.eventType),
        needsSetPiece: !editingEventId && setPieceRequired(p.eventType),
        needsNotes: def.needsNotes,
        outcomeRequired: def.outcomeRequired,
        outcomeChoices: def.outcomes.length,
      },
    );
    const blocking = blockingIssues(issues);
    if (blocking.length > 0) {
      toast.error(blocking[0]!.message);
      return;
    }
    for (const w of issues.filter((i) => i.level === "warning")) {
      toast.warning(w.message, { duration: 2500 });
    }

    // Edit mode: patch the existing event; skip possession auto-flow.
    if (editingEventId) {
      await updateEventM.mutateAsync({
        id: editingEventId,
        patch: {
          event_type: p.eventType,
          outcome: p.outcome ?? def.outcomes[0],
          player_id: p.playerId ?? null,
          related_player_id: p.relatedPlayerId ?? null,
          x_start: p.xStart ?? null,
          y_start: p.yStart ?? null,
          x_end: p.xEnd ?? null,
          y_end: p.yEnd ?? null,
          body_part: p.bodyPart ?? null,
          set_piece: p.eventType === "penalty_save" ? "penalty" : p.setPiece ?? null,
          ...(videoDriven && p.videoStartMs != null
            ? (() => {
                const el = videoMsToElapsedMs(
                  p.videoStartMs,
                  video.clockOffsetMs,
                  state.clock.period,
                );
                const ms = floorToMinuteSecond(el, state.clock.period);
                return {
                  video_source_id: video.source?.id ?? null,
                  video_start_ms: p.videoStartMs,
                  video_end_ms: p.videoEndMs ?? p.videoStartMs,
                  minute: ms.minute,
                  second: ms.second,
                  clock_ms: absoluteClockMs(state.clock.period, el),
                };
              })()
            : {}),
          metadata: {
            ...p.originalMetadata,
            save_geometry: null,
            ...saveGeometryMetadata(p.eventType, p.saveShotOriginConfirmed),
            ...(p.eventType === "conceded_goal" ? writeConcededMeta(resolveConceded(p)) : {}),
            ...((p.note ?? "").trim() ? { note: p.note!.trim() } : {}),
            ...(p.goalPlacement ? { goal_placement: p.goalPlacement } : {}),
          },
        },
      });

      setEditingEventId(null);
      store.clearPending();
      return;
    }

    // A conceded goal is stored on the opponent side by definition — it is a
    // situation against us, not one of our actions.
    const actorInSquad = squad.find((s) => s.player_id === p.playerId);
    const side: "own" | "opponent" =
      p.eventType === "conceded_goal" ? "opponent" : actorInSquad ? "own" : "opponent";
    const possId =
      def.needsPlayer || def.supportsSequence
        ? await ensurePossession(side)
        : state.currentPossessionId;

    const suggestion = suggestPossessionChange({
      eventType: p.eventType,
      outcome: (p.outcome ?? def.outcomes[0]) as never,
      actorSide: side,
      currentTeam: state.currentTeam,
    });

    // The explicitly marked video moments own the timing of this action. Only
    // when no video drives tagging do we fall back to the snapshot taken when
    // the tag started; nothing is ever invented.
    const snap = tagStampRef.current;
    const markedStart = videoDriven ? (p.videoStartMs ?? null) : null;
    const markedEnd = videoDriven ? (p.videoEndMs ?? markedStart) : null;
    const tagPeriod = (snap?.period ?? state.clock.period) as typeof state.clock.period;
    const markedElapsedMs =
      markedStart != null
        ? videoMsToElapsedMs(markedStart, video.clockOffsetMs, tagPeriod)
        : null;
    const markedMs = markedElapsedMs != null ? floorToMinuteSecond(markedElapsedMs, tagPeriod) : null;
    const tagMinute = markedMs?.minute ?? snap?.minute ?? minute;
    const tagSecond = markedMs?.second ?? snap?.second ?? second;
    const tagElapsedMs = markedElapsedMs ?? snap?.elapsedMs ?? Math.round(store.elapsedMs);
    const startStamp = snap?.stamp ?? null;
    const videoStartMs = markedStart ?? startStamp?.videoMs ?? null;
    const videoEndMs = markedEnd ?? videoStartMs;


    const createdRow = await createM.mutateAsync({
      match_id: matchId,
      event_type: p.eventType,
      outcome: p.outcome ?? def.outcomes[0],
      side,
      period: tagPeriod,
      minute: tagMinute,
      second: tagSecond,
      clock_ms: absoluteClockMs(tagPeriod, tagElapsedMs),
      video_source_id: startStamp?.sourceId ?? video.source?.id ?? null,
      video_start_ms: videoStartMs,
      video_end_ms: videoEndMs,
      video_duration_ms:
        startStamp?.durationMs ?? video.playback.durationMs ?? video.source?.duration_ms ?? null,

      player_id: p.playerId ?? null,
      related_player_id: p.relatedPlayerId ?? null,
      x_start: p.xStart ?? null,
      y_start: p.yStart ?? null,
      x_end: p.xEnd ?? null,
      y_end: p.yEnd ?? null,
      body_part: p.bodyPart ?? null,
      set_piece: p.eventType === "penalty_save" ? "penalty" : p.setPiece ?? defaultSetPiece(p.eventType),
      possession_id: possId ?? null,
      tags: [],
      metadata: {
        ...saveGeometryMetadata(p.eventType, p.saveShotOriginConfirmed),
        ...(p.eventType === "conceded_goal" ? writeConcededMeta(resolveConceded(p)) : {}),
        ...((p.note ?? "").trim() ? { note: p.note!.trim() } : {}),
        ...(p.goalPlacement ? { goal_placement: p.goalPlacement } : {}),
      },
    });

    // Suggested possession change → auto-end current + start new.
    if (suggestion && state.currentPossessionId) {
      await endPossM.mutateAsync(state.currentPossessionId);
      await startPossM.mutateAsync({ team: suggestion.team, phase: suggestion.phase });
      toast.message(`Possession changed: ${suggestion.reason}`);
    }

    tagStampRef.current = null;
    store.clearPending();

    // Guided sequence chaining. A pass that succeeded AND has a tagged receiver
    // hands the ball on, so the next tag opens immediately with that receiver as
    // the actor. Anything else (failure, shot, loss) closes the chain.
    if (seqMode) {
      const chainedType = p.eventType;
      const createdId = (createdRow as { id?: string } | undefined)?.id ?? null;
      const nameOf = (id: string | null | undefined) =>
        id ? (roster.find((r) => r.id === id)?.full_name ?? null) : null;
      const reviewed: ReviewedEvent[] = createdId
        ? [
            ...(chain?.actions ?? []),
            {
              id: createdId,
              eventType: chainedType,
              outcome: (p.outcome ?? def.outcomes[0]) as string,
              playerName: nameOf(p.playerId),
              receiverName: nameOf(p.relatedPlayerId),
            },
          ]
        : (chain?.actions ?? []);
      const chainStartMs = chain?.startMs ?? videoStartMs ?? null;
      // Who holds the ball next: the tagged receiver after a pass, the same
      // player after a successful carry, nobody when the chain ends.
      const nextPlayerId = nextBallCarrier(
        chainedType,
        (p.outcome ?? def.outcomes[0]) as string,
        p.playerId,
        p.relatedPlayerId,
      );
      const carriesOn = nextPlayerId != null;
      const count = (chain?.count ?? 0) + 1;
      const segment =
        p.xStart != null && p.yStart != null && p.xEnd != null && p.yEnd != null
          ? { x1: p.xStart, y1: p.yStart, x2: p.xEnd, y2: p.yEnd }
          : null;
      if (carriesOn) {
        // Where the ball ended up — the receipt point of a pass, or where the
        // carry finished. Falls back to the action's start when no end point was
        // tagged — nothing is invented beyond what was tagged.
        const receiveX = p.xEnd ?? p.xStart ?? null;
        const receiveY = p.yEnd ?? p.yStart ?? null;
        setChain({
          count,
          closed: false,
          lastPlayerId: nextPlayerId,
          previousVideoEndMs: videoEndMs,
          trail: [...(chain?.trail ?? []), ...(segment ? [segment] : [])],
          lastPoint:
            receiveX != null && receiveY != null ? { x: receiveX, y: receiveY } : null,
          actions: reviewed,
          startMs: chainStartMs,
        });
        beginEvent(chainedType);
        const liveNow = videoDriven ? video.readCurrentMs() : null;
        const nextStart =
          liveNow != null && videoEndMs != null
            ? Math.max(Math.round(liveNow), videoEndMs)
            : (videoEndMs ?? (liveNow != null ? Math.round(liveNow) : null));
        store.updatePending({
          playerId: nextPlayerId,
          // Prefilled from where the ball ended — visible on the pitch, editable.
          xStart: receiveX,
          yStart: receiveY,
          // Receipt is the earliest possible start; if the analyst has already
          // moved the video on, that later position is the real moment.
          videoStartMs: nextStart,
          videoEndMs: null,
        });


        store.selectPlayer(nextPlayerId);

      } else {
        const terminalX = p.xEnd ?? p.xStart ?? chain?.lastPoint?.x ?? null;
        const terminalY = p.yEnd ?? p.yStart ?? chain?.lastPoint?.y ?? null;
        setChain({
          count,
          closed: true,
          lastPlayerId: null,
          previousVideoEndMs: videoEndMs,
          trail: [...(chain?.trail ?? []), ...(segment ? [segment] : [])],
          lastPoint:
            terminalX != null && terminalY != null ? { x: terminalX, y: terminalY } : null,
          actions: reviewed,
          startMs: chainStartMs,
        });
        toast.success(`Sequence finished — ${count} action${count === 1 ? "" : "s"} tagged`);
      }

    }
  }

  // Load an existing event into the pending form for editing. Reuses the
  // exact same form the create-flow uses — no modal, no popup.
  function editEvent(id: string) {
    const ev = events.find((e) => e.id === id);
    if (!ev) return;
    setSelectedEventId(id);
    setEditingEventId(id);
    store.setState((s) => ({
      ...s,
      pending: {
        eventType: ev.event_type as never,
        outcome: (ev.outcome ?? "neutral") as never,
        playerId: ev.player_id,
        relatedPlayerId: ev.related_player_id,
        note:
          (((ev as { metadata?: { note?: unknown } }).metadata?.note as string | undefined) ??
            null) || null,

        xStart: ev.x_start ?? null,
        yStart: ev.y_start ?? null,
        xEnd: ev.x_end ?? null,
        yEnd: ev.y_end ?? null,
        goalPlacement: readGoalPlacement((ev as { metadata?: unknown }).metadata),
        saveShotOriginConfirmed: hasSaveShotOrigin(ev.metadata),
        originalMetadata: ev.metadata && typeof ev.metadata === "object" && !Array.isArray(ev.metadata) ? ev.metadata as Record<string, unknown> : {},
        bodyPart: ev.body_part ?? null,
        setPiece: ev.set_piece ?? null,
        videoStartMs: (ev as { video_start_ms?: number | null }).video_start_ms ?? null,
        videoEndMs: (ev as { video_end_ms?: number | null }).video_end_ms ?? null,
        conceded:
          ev.event_type === "conceded_goal"
            ? readConcededMeta((ev as { metadata?: unknown }).metadata)
            : undefined,
      },

    }));
  }

  async function undo() {
    const top = store.popUndo();
    if (!top) return;
    await deleteM.mutateAsync(top.eventId);
    toast.message("Undid last event");
  }

  async function handleEndPossession() {
    if (!state.currentPossessionId) return;
    await endPossM.mutateAsync(state.currentPossessionId);
    const nextTeam = state.currentTeam === "own" ? "opponent" : "own";
    await startPossM.mutateAsync({ team: nextTeam, phase: "build_up" });
  }

  // Autosave recovery: flush queued tags on mount and whenever we come back
  // online. Timestamps were frozen when each tag was made.
  useEffect(() => {
    let cancelled = false;
    const flush = async () => {
      if (readOutbox(matchId).length === 0) return;
      const res = await flushOutbox(matchId, (payload) =>
        createEvent({ data: payload as Parameters<typeof createEvent>[0]["data"] }),
      );
      if (cancelled) return;
      setQueuedCount(readOutbox(matchId).length);
      if (res.sent > 0) {
        qc.invalidateQueries({ queryKey: qk.matches.events(matchId) });
        qc.invalidateQueries({ queryKey: qk.matches.detail(matchId) });

        toast.success(`${res.sent} offline tag${res.sent === 1 ? "" : "s"} synced`);
      }
    };
    void flush();
    const onOnline = () => void flush();
    window.addEventListener("online", onOnline);
    return () => {
      cancelled = true;
      window.removeEventListener("online", onOnline);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [matchId]);

  // Keyboard shortcuts
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      // Never hijack typing (inputs, textareas, rich text).
      if (isTypingTarget(e.target)) return;
      if (e.code === "Space") {
        e.preventDefault();
        // Space plays/pauses the VIDEO when one is attached — the clock follows.
        if (videoDriven) video.togglePlay();
        else store.toggleClock();
        return;
      }
      if (videoDriven && (e.key === "ArrowLeft" || e.key === "ArrowRight")) {
        e.preventDefault();
        video.seekBy(e.key === "ArrowLeft" ? -SEEK_STEP_MS : SEEK_STEP_MS);
        return;
      }
      if (e.key === "Enter" && state.pending) {
        e.preventDefault();
        void commitPending();
        return;
      }
      // Receiver by shirt number: while a tag that needs a receiver is open,
      // typing the digits picks that teammate. Two-digit numbers are collected
      // within a short window, so "1" then "0" selects #10 and not #1.
      if (
        state.pending &&
        /^[0-9]$/.test(e.key) &&
        !e.ctrlKey &&
        !e.metaKey &&
        !e.altKey &&
        receiverRequired(state.pending.eventType, seqMode, state.pending.outcome ?? null)
      ) {
        e.preventDefault();
        const now = Date.now();
        const buf = jerseyRef.current;
        const digits = now - buf.at < 900 ? `${buf.text}${e.key}`.slice(-2) : e.key;
        jerseyRef.current = { text: digits, at: now };
        const exact = findByJersey(roster, Number(digits), state.pending.playerId);
        const single = findByJersey(roster, Number(e.key), state.pending.playerId);
        const pick = exact ?? single;
        if (pick) store.updatePending({ relatedPlayerId: pick.id });
        return;
      }
      // While a tag is open the video moments own S / E.
      if (state.pending && videoDriven && !e.ctrlKey && !e.metaKey && !e.altKey) {
        const k = e.key.toLowerCase();
        if (k === "s") {
          e.preventDefault();
          markVideoStart();
          return;
        }
        if (k === "e") {
          e.preventDefault();
          markVideoEnd();
          return;
        }
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
        e.preventDefault();
        void undo();
        return;
      }

      // Workspace shortcuts
      if (e.key.toLowerCase() === "f" && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        ws.actions.setPanelOpen(!ws.state.panelOpen);
        return;
      }
      if (e.key.toLowerCase() === "b" && !e.ctrlKey && !e.metaKey && selectedEventId) {
        e.preventDefault();
        ws.actions.toggleBookmark(selectedEventId);
        return;
      }
      if (e.key === "Escape") {
        if (ws.state.focus.kind !== "none") {
          e.preventDefault();
          ws.actions.clearFocus();
          return;
        }
        if (ws.state.selection.length) {
          e.preventDefault();
          ws.actions.clearSelection();
          return;
        }
      }
      // event hotkeys
      const found = Object.values(EVENT_DEF_MAP).find(
        (d) => d.hotkey && d.hotkey === e.key.toLowerCase(),
      );
      if (found) {
        e.preventDefault();
        requestEvent(found.type);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    state.pending,
    state.currentPossessionId,
    state.selectedPlayerId,
    ws.state.panelOpen,
    ws.state.focus.kind,
    ws.state.selection.length,
    selectedEventId,
    videoDriven,
  ]);

  // When the user picks an event, pre-fill player from selection.
  useEffect(() => {
    if (state.pending && !state.pending.playerId && state.selectedPlayerId) {
      store.updatePending({ playerId: state.selectedPlayerId });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.pending?.eventType]);

  // Completed matches stay locked until an analyst explicitly unlocks
  // corrections; the server still enforces edit permission on every save.
  const readOnly = status === "completed" && !editUnlocked;
  const timelinePoss = possessionsIndexed.map((p) => ({
    id: p.id,
    team: p.team,
    phase: p.phase,
    index: p.index,
  }));

  return (
    <div className="flex min-h-[calc(100vh-4rem)] flex-col gap-2 p-2">
      <LayoutToolbar store={layout} />

      <WorkspaceCanvas
        store={layout}
        slots={{
          "match-header": (
            <div className="flex flex-wrap items-center justify-between gap-3 px-3 py-2">
              <div className="flex items-center gap-3">
                <PageHeader title={`vs ${opponent}`} />
                <MatchStatusBadge status={status} />
                {queuedCount > 0 && (
                  <Badge variant="outline" className="border-amber-500/50 text-amber-600">
                    {queuedCount} tag{queuedCount === 1 ? "" : "s"} queued offline
                  </Badge>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {/* Change history — recover any earlier version of an event, or
                    events deleted by mistake. Read-only for the data itself. */}
                {status === "completed" && (
                  <Button
                    size="sm"
                    variant={editUnlocked ? "default" : "outline"}
                    className="h-7 px-2 text-xs"
                    onClick={() => {
                      setEditUnlocked((v) => !v);
                      if (editUnlocked) {
                        store.setState((s) => ({ ...s, pending: null }));
                        setEditingEventId(null);
                      } else {
                        toast.message("Editing unlocked — click any event on the timeline to edit it");
                      }
                    }}
                  >
                    {editUnlocked ? "Done editing" : "Edit events"}
                  </Button>
                )}
                <EventHistoryDialog matchId={matchId} readOnly={readOnly} />
                {/* Period coverage — every tagged period with its event count, so a
                    locked view never hides work silently. Clicking switches the clock. */}
                <div className="flex items-center gap-1 rounded border bg-muted/40 px-1 py-0.5">
                  {periodCounts.map((p) => (
                    <button
                      key={p.period}
                      type="button"
                      onClick={() => store.setPeriod(p.period as never)}
                      className={`rounded px-2 py-0.5 text-[11px] ${
                        p.period === state.clock.period
                          ? "bg-primary text-primary-foreground"
                          : "hover:bg-accent"
                      }`}
                      title={`${p.count} tagged events in ${p.label}`}
                    >
                      {p.label} · {p.count}
                    </button>
                  ))}
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant={periodLock ? "secondary" : "ghost"}
                  className="gap-1"
                  onClick={() => setPeriodLock((v) => !v)}
                  title="Show only the events of the period currently on the clock"
                >
                  {periodLock ? "This period only" : "All periods"}
                  {periodLock && hiddenByPeriod > 0 && (
                    <Badge variant="outline" className="ml-1 h-4 px-1 text-[10px]">
                      {hiddenByPeriod} hidden
                    </Badge>
                  )}
                </Button>

                <TooltipProvider delayDuration={200}>
                  <AttackDirectionToggle
                    matchId={matchId}
                    periods={directionPeriods}
                    value={direction}
                    resolved={resolvedDirection}
                    onChange={setDirectionOverride}
                  />
                </TooltipProvider>

                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="gap-1"
                  onClick={() => ws.actions.setPanelOpen(true)}
                  title="Layers, filters, focus & bookmarks (F)"
                >
                  <Filter className="h-3.5 w-3.5" />
                  Filters
                  {ws.activeFilterCount > 0 && (
                    <Badge variant="secondary" className="ml-1 h-4 px-1 text-[10px]">
                      {ws.activeFilterCount}
                    </Badge>
                  )}
                  {ws.anyLayerOff && (
                    <span
                      className="ml-1 h-1.5 w-1.5 rounded-full bg-amber-500"
                      title="Some layers hidden"
                    />
                  )}
                </Button>
                <button
                  type="button"
                  className="rounded border px-2 py-1 text-xs hover:bg-accent"
                  onClick={() => {
                    const payload = {
                      exported_at: new Date().toISOString(),
                      match: { id: matchId, opponent, status, formation: formationKey },
                      squad,
                      possessions,
                      events,
                      workspace: ws.state,
                      filtered_count: filteredEvents.length,
                      counts: { events: events.length, possessions: possessions.length },
                    };
                    const blob = new Blob([JSON.stringify(payload, null, 2)], {
                      type: "application/json",
                    });
                    const url = URL.createObjectURL(blob);
                    const a = document.createElement("a");
                    a.href = url;
                    a.download = `match-${matchId}-${new Date().toISOString().slice(0, 10)}.json`;
                    a.click();
                    URL.revokeObjectURL(url);
                    toast.success("Exported match JSON");
                  }}
                >
                  Export JSON
                </button>
                <MatchClock store={store} videoDriven={videoDriven} displayMs={displayElapsedMs} />
              </div>
            </div>
          ),

          "focus-bar": (
            <div className="px-3 py-2">
              <FocusModeBar store={ws} roster={roster} possessions={possessionsIndexed} />
            </div>
          ),

          "event-palette": (
            <div className="flex h-full min-h-0 flex-col">
              {!videoDriven && (
                <div className="border-b bg-amber-500/10 px-3 py-2 text-[11px] text-amber-700">
                  Attach the match video for this half (link or file) before tagging — every action
                  needs its own moment on the video.
                </div>
              )}
              <div className={cn("min-h-0 flex-1", !videoDriven && "pointer-events-none opacity-50")}>
                <EventPalette
                  activeType={state.pending?.eventType ?? null}
                  onPick={(t) => {
                    if (readOnly) {
                      toast.error("Match is submitted — read-only");
                      return;
                    }
                     requestEvent(t);
                  }}
                />
              </div>
            </div>
          ),


          pitch: (
            <div className="flex min-w-0 flex-1 flex-col p-3">
              {/* Pitch clutter controls — display only, no filter/data changes. */}
              <div className="mb-2 flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant={tagsVisible ? "outline" : "secondary"}
                  className="gap-1"
                  onClick={() => setTagsVisible((v) => !v)}
                  title="Hide or show every tagged event on the pitch"
                >
                  {tagsVisible ? (
                    <Eye className="h-3.5 w-3.5" />
                  ) : (
                    <EyeOff className="h-3.5 w-3.5" />
                  )}
                  {tagsVisible ? "Tags visible" : "Tags hidden"}
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant={dimOld ? "secondary" : "ghost"}
                  className="h-7 px-2 text-xs"
                  disabled={!tagsVisible}
                  onClick={() => setDimOld((v) => !v)}
                  title="Fade the pitch markers so the pitch stays readable"
                >
                  Dim markers
                </Button>
                <span className="text-xs tabular-nums text-muted-foreground">
                  {overlayEvents.length} on pitch
                </span>
                 {chain && !chain.closed ? (
                   <div className="ml-auto flex items-center gap-2 rounded border border-primary bg-primary/10 px-2 py-1 text-xs">
                    <span className="tabular-nums">
                       Sequence · {chain.count} action{chain.count === 1 ? "" : "s"}
                    </span>
                     {chain.lastPlayerId ? (
                      <span className="text-muted-foreground">
                        next: {rosterMap.get(chain.lastPlayerId)?.full_name ?? "receiver"}
                      </span>
                    ) : null}
                     <Button
                      type="button"
                       size="sm"
                       className="h-8 gap-1"
                      onClick={() => {
                         setChain((current) => current ? { ...current, closed: true } : current);
                         setSeqMode(false);
                        store.clearPending();
                      }}
                    >
                       <Square className="h-3.5 w-3.5" /> Finish sequence
                     </Button>
                   </div>
                ) : null}
              </div>

              <PitchCanvas
                start={
                  state.pending?.xStart != null
                    ? { x: state.pending.xStart, y: state.pending.yStart ?? 50 }
                    : null
                }
                end={
                  state.pending?.xEnd != null
                    ? { x: state.pending.xEnd, y: state.pending.yEnd ?? 50 }
                    : null
                }
                needsStart={
                  state.pending ? taggingEventDef(state.pending.eventType, state.pending.saveShotOriginConfirmed)?.needsStart : false
                }
                needsEnd={state.pending ? taggingEventDef(state.pending.eventType, state.pending.saveShotOriginConfirmed)?.needsEnd : false}
                lockStart={Boolean(seqMode && chain && !chain.closed && chain.lastPoint)}
                onStartPick={(p) => store.updatePending({ xStart: p.x, yStart: p.y })}
                onEndPick={(p) => store.updatePending({ xEnd: p.x, yEnd: p.y })}
                attackDirection={resolvedDirection.get(state.clock.period) ?? "right"}
              >
                {/* Live sequence trail stays visible independently of saved-tag
                    visibility, preserving the active path and next point. */}
                {seqMode && chain && (chain.trail.length > 0 || chain.lastPoint) ? (
                  (() => {
                    const flip =
                      (resolvedDirection.get(state.clock.period) ?? "right") === "left";
                    const fx = (x: number) => (flip ? 100 - x : x);
                    return (
                      <svg
                        viewBox="0 0 100 100"
                        preserveAspectRatio="none"
                        className="pointer-events-none absolute inset-0 h-full w-full"
                      >
                        {chain.trail.map((s, i) => (
                          <g key={`chain-${i}`}>
                            <line
                              x1={fx(s.x1)}
                              y1={s.y1}
                              x2={fx(s.x2)}
                              y2={s.y2}
                              stroke="#38bdf8"
                              strokeWidth={0.5}
                              strokeLinecap="round"
                              opacity={0.95}
                            />
                            <circle cx={fx(s.x1)} cy={s.y1} r={0.9} fill="#38bdf8" />
                            <text
                              x={fx(s.x1)}
                              y={s.y1 - 1.8}
                              fill="#e0f2fe"
                              fontSize={2.6}
                              textAnchor="middle"
                            >
                              {i + 1}
                            </text>
                          </g>
                        ))}
                        {chain.lastPoint ? (
                          <g>
                            <circle
                              cx={fx(chain.lastPoint.x)}
                              cy={chain.lastPoint.y}
                              r={1.5}
                              fill="none"
                              stroke="#38bdf8"
                              strokeWidth={0.4}
                            />
                            {chain.lastPlayerId ? (
                              <text
                                x={fx(chain.lastPoint.x)}
                                y={chain.lastPoint.y + 4}
                                fill="#e0f2fe"
                                fontSize={2.6}
                                textAnchor="middle"
                              >
                                {rosterMap.get(chain.lastPlayerId)?.full_name ?? ""}
                              </text>
                            ) : null}
                          </g>
                        ) : null}
                      </svg>
                    );
                  })()
                ) : null}
                <g opacity={dimOld ? 0.45 : 1}>

                  <PitchEventsOverlay
                    events={overlayEvents}
                    roster={roster}
                    flipX={(resolvedDirection.get(state.clock.period) ?? "right") === "left"}
                    hoveredId={hoveredEventId}
                    selectedId={selectedEventId}
                    bookmarkedIds={bookmarksSet}
                    multiSelectedIds={multiSet}
                    onHover={setHoveredEventId}
                    onSelect={(id, opts) => {
                      if (id && opts?.additive) {
                        ws.actions.toggleSelected(id);
                        return;
                      }
                      if (id && !readOnly) editEvent(id);
                      else setSelectedEventId(id);
                    }}
                  />
                </g>
              </PitchCanvas>
              <div className="mt-2 flex items-center justify-between text-xs text-muted-foreground">
                <span>
                  Shortcuts: <kbd className="rounded border px-1">Space</kbd> play/pause ·{" "}
                  <kbd className="rounded border px-1">Enter</kbd> save ·{" "}
                  <kbd className="rounded border px-1">Ctrl+Z</kbd> undo ·{" "}
                  <kbd className="rounded border px-1">F</kbd> filters ·{" "}
                  <kbd className="rounded border px-1">B</kbd> bookmark
                </span>
                {filteredEvents.length !== events.length && (
                  <span className="tabular-nums">
                    Showing {filteredEvents.length} of {events.length}
                    {periodLock ? " (period-locked)" : ""}
                  </span>
                )}
              </div>
            </div>
          ),

          "side-panel": state.pending ? (
            <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
              <EventDetailsForm
                pending={state.pending}
                squad={squad}
                roster={roster}
                formationKey={formationKey}
                onChange={(patch) => store.updatePending(patch)}
                onSave={() => void commitPending()}
                onCancel={() => {
                  tagStampRef.current = null;
                  store.clearPending();
                  setEditingEventId(null);
                }}
                saving={createM.isPending || updateEventM.isPending}
                videoAttached={videoDriven}
                previousVideoEndMs={editingEventId ? null : videoGuardMs}
                sequenceMode={seqMode}
                onMarkVideoStart={markVideoStart}
                onMarkVideoEnd={markVideoEnd}
                attackingLeft={(resolvedDirection.get(state.clock.period) ?? "right") === "left"}
                onNudgeVideo={videoDriven ? (ms) => video.seekBy(ms) : undefined}
                playbackRate={video.rate}
                onPlaybackRate={videoDriven ? video.setRate : undefined}

              />
            </div>
          ) : (
            <div className="flex h-full min-h-0 flex-col">
              {chain?.closed && chain.actions.length > 0 && (
                <SequenceReview
                  actions={chain.actions}
                  startMs={chain.startMs}
                  endMs={chain.previousVideoEndMs}
                  readOnly={readOnly}
                  onEdit={(id) => editEvent(id)}
                  onDelete={(id) => {
                    deleteM.mutate(id);
                    setChain((c) =>
                      c ? { ...c, actions: c.actions.filter((a) => a.id !== id) } : c,
                    );
                  }}
                  onDismiss={() => setChain(null)}
                />
              )}
              <div className="flex min-h-0 flex-1 flex-col">
                <PlayerSelector
                  squad={squad}
                  roster={roster}
                  formationKey={formationKey}
                  selectedId={state.selectedPlayerId}
                  viewMode={state.playerViewMode}
                  onViewModeChange={store.setPlayerViewMode}
                  onSelect={store.selectPlayer}
                  playerStats={playerStats}
                   activeSlots={onPitch.slots}
                   availableSubstituteIds={onPitch.availableSubstituteIds}
                   onSubstitution={readOnly ? undefined : () => setSubstitutionOpen(true)}
                />
              </div>
              <div className="shrink-0">
                <PossessionPanel
                  possessionIndex={currentPoss?.index ?? possessionsIndexed.length + 1}
                  team={state.currentTeam}
                  eventCount={currentPossEventCount}
                  onTeamChange={(t) => {
                    store.setPossession(state.currentPossessionId, t, state.currentPhase);
                    if (state.currentPossessionId)
                      updatePossM.mutate({ id: state.currentPossessionId, team: t });
                  }}
                  onEndPossession={() => void handleEndPossession()}
                />
              </div>
              <HalfQualityChecklist events={events as never} />
            </div>
          ),

          video: <VideoPlayerWidget video={video} readOnly={readOnly} />,

          timeline: (
            <EventTimeline
              events={filteredEvents}
              possessions={timelinePoss}
              roster={roster}
              onDelete={(id) => {
                if (!readOnly) deleteM.mutate(id);
              }}
              onJumpTo={(m, s) => {
                if (videoDriven) video.seekToClockMs((m * 60 + s) * 1000);
                else store.jumpTo(state.clock.period, m, s);
              }}
              onPlayClip={(id) => {
                const ev = events.find((e) => e.id === id);
                if (ev) clips.openClip(ev);
              }}
              clipStatusOf={(id) => {
                const ev = events.find((e) => e.id === id);
                return ev ? clips.clipStatus(ev) : "no-timing";
              }}
              hiddenEventCount={hiddenByWorkspace}
              onShowAllEvents={() => {
                ws.actions.resetFilters();
                ws.actions.resetLayers();
                ws.actions.clearFocus();
              }}
              hoveredId={hoveredEventId}
              selectedId={selectedEventId}
              onHover={setHoveredEventId}
              onSelect={(id, opts) => {
                if (id && opts?.additive) {
                  ws.actions.toggleSelected(id);
                  return;
                }
                if (id && !readOnly) editEvent(id);
                else setSelectedEventId(id);
              }}
              bookmarkedIds={bookmarksSet}
              multiSelectedIds={multiSet}
              notedIds={notedSet}
              onToggleBookmark={(id) => ws.actions.toggleBookmark(id)}
            />
          ),
        }}
      />

      <WorkspacePanel
        store={ws}
        roster={roster}
        events={events}
        possessions={possessionsIndexed}
        onJumpTo={(id) => {
          const ev = events.find((e) => e.id === id);
          if (!ev) return;
          setSelectedEventId(id);
          const target = (ev as { video_start_ms?: number | null }).video_start_ms;
          if (videoDriven && target != null) video.seekToVideoMs(target);
          else if (videoDriven) video.seekToClockMs((ev.minute * 60 + ev.second) * 1000);
          else store.jumpTo(state.clock.period, ev.minute, ev.second);
        }}
      />
      <SequenceChoiceDialog
        open={sequenceChoiceType != null}
        onOpenChange={(open) => {
          if (!open) setSequenceChoiceType(null);
        }}
        onSequence={() => {
          const type = sequenceChoiceType;
          setSequenceChoiceType(null);
          setSeqMode(true);
          setChain(null);
          if (type) beginEvent(type);
        }}
        onSingle={() => {
          const type = sequenceChoiceType;
          setSequenceChoiceType(null);
          setSeqMode(false);
          if (type) beginEvent(type);
        }}
      />
      <SubstitutionDialog
        open={substitutionOpen}
        onOpenChange={setSubstitutionOpen}
        roster={roster}
        activePlayerIds={onPitch.activePlayerIds}
        availableSubstituteIds={onPitch.availableSubstituteIds}
        clockLabel={`${String(currentTaggingTime().minute).padStart(2, "0")}:${String(currentTaggingTime().second).padStart(2, "0")}`}
        saving={substitutionM.isPending}
        onConfirm={(outgoingId, incomingId) => substitutionM.mutate({ outgoingId, incomingId })}
      />
    </div>
  );
}

// keep a reference to elapsedMs export so tree-shaking doesn't complain
export const _keep = { elapsedMs: 0 };
