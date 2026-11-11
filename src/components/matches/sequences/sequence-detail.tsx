// Sequence detail — right-hand panel of the Sequence Workspace. Shows the
// selected sequence's full context: classification & confidence, derived
// metrics (with honest "unavailable" states), the event chain on the pitch,
// an ordered event timeline, and video playback. Video uses only the shared
// ClipPlayerProvider / VizPlaylist — no second timing system.

import { useMemo, useState } from "react";
import { ChevronDown, ChevronRight, ListVideo, Map as MapIcon, Play, Save } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { cn } from "@/lib/utils";
import { EVENT_DEF_MAP } from "@/lib/matches/event-schema";
import { clipStatusMessage } from "@/lib/matches/video-clip";
import { useClipPlayer } from "@/components/matches/maps/video/clip-player-provider";
import { VizPlaylist } from "@/components/matches/maps/center/viz-playlist";
import type { OverlayEvent } from "@/components/matches/tagging/event-selection";
import type { RosterPlayer } from "@/components/matches/squad-picker";
import {
  ORDER_CONFIDENCE_HELP,
  ORDER_CONFIDENCE_LABEL,
  type MatchSequence,
} from "@/lib/sequences";
import {
  CONFIDENCE_LABEL,
  END_REASON_LABEL,
  PERIOD_LABEL,
  SEQUENCE_OUTCOME_LABEL,
  SEQUENCE_TYPE_LABEL,
  START_REASON_LABEL,
} from "./sequence-labels";
import { SequencePitchMap } from "./sequence-pitch-map";
import { SequencePlaylistPanel } from "./sequence-playlist-panel";
import { useFullSequenceClip } from "./use-full-sequence-clip";
import { PATH_JOIN_TOLERANCE } from "./sequence-path";

const pct = (n: number) => `${Math.round(n * 100)}%`;

const THIRD_LABEL: Record<string, string> = {
  defensive: "Defensive third",
  middle: "Middle third",
  attacking: "Final third",
  unknown: "Not available",
};

const VIDEO_STATUS_LABEL: Record<string, string> = {
  available: "Full sequence available",
  incomplete: "Partial timing",
  unavailable: "Video unavailable",
};

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-md border px-2.5 py-1.5">
      <div className="text-sm font-semibold tabular-nums">{value}</div>
      <div className="text-[10px] text-muted-foreground">{label}</div>
    </div>
  );
}

export function SequenceDetail({
  matchId,
  sequence,
  eventsById,
  roster,
  matchLabel,
  mirrored,
}: {
  matchId: string;
  sequence: MatchSequence;
  eventsById: Map<string, OverlayEvent>;
  roster: Map<string, RosterPlayer>;
  matchLabel: string;
  mirrored: boolean;
}) {
  const [view, setView] = useState<"map" | "playlist" | "playlists">("map");
  const [activeEventId, setActiveEventId] = useState<string | null>(null);
  const { openClip, clipStatus } = useClipPlayer();

  const events = useMemo(
    () =>
      sequence.event_ids
        .map((id) => eventsById.get(id))
        .filter((e): e is OverlayEvent => e != null),
    [sequence, eventsById],
  );

  const playerName = (id: string | null | undefined) =>
    (id && roster.get(id)?.full_name) || "Unknown player";

  const order = sequence.order;
  const firstPlayable = useMemo(
    () => events.find((e) => clipStatus(e) === "ready") ?? null,
    [events, clipStatus],
  );
  const [showEvents, setShowEvents] = useState(true);
  const full = useFullSequenceClip(
    events,
    `Sequence #${sequence.index} · ${SEQUENCE_TYPE_LABEL[sequence.sequence_type]} → ${SEQUENCE_OUTCOME_LABEL[sequence.outcome]}`,
  );

  const m = sequence.metrics;

  return (
    <div className="flex h-full min-h-0 flex-col gap-3">
      {/* Classification header */}
      <div className="flex flex-wrap items-center gap-1.5">
        <Badge className="tabular-nums" data-testid="sequence-number">
          Sequence #{sequence.index}
        </Badge>
        <Badge variant="secondary">{SEQUENCE_TYPE_LABEL[sequence.sequence_type]}</Badge>
        <Badge variant="outline">{SEQUENCE_OUTCOME_LABEL[sequence.outcome]}</Badge>
        <Badge variant="outline" className="font-normal">
          {CONFIDENCE_LABEL[sequence.confidence.level]} confidence
        </Badge>
        <Badge
          variant="outline"
          className="font-normal"
          title={ORDER_CONFIDENCE_HELP[order.confidence]}
          data-testid="order-confidence"
        >
          {ORDER_CONFIDENCE_LABEL[order.confidence]}
        </Badge>
        <span className="text-[11px] text-muted-foreground tabular-nums">
          {PERIOD_LABEL[sequence.period] ?? sequence.period} · {sequence.start_time.minute ?? "—"}:
          {String(sequence.start_time.second ?? 0).padStart(2, "0")} –{" "}
          {sequence.end_time.minute ?? "—"}:
          {String(sequence.end_time.second ?? 0).padStart(2, "0")}
        </span>
      </div>
      <p className="text-[11px] text-muted-foreground" data-testid="sequence-context">
        Start zone: {THIRD_LABEL[sequence.metrics.startThird ?? "unknown"]}
        {" · "}Start: {START_REASON_LABEL[sequence.start_reason]}
        {" · "}End: {END_REASON_LABEL[sequence.end_reason]}
        {sequence.transition_status === "ambiguous" && " — the boundary to the next sequence is ambiguous; reported, not guessed."}
        {!sequence.startKnown &&
          " — partial possession: the tagged events are real, but how possession began was not tagged."}
      </p>

      {order.warnings.length > 0 && (
        <ul
          className="flex flex-col gap-0.5 rounded-md border border-dashed px-2.5 py-1.5 text-[11px] text-muted-foreground"
          data-testid="order-warnings"
        >
          {order.warnings.map((w) => (
            <li key={w}>{w}</li>
          ))}
        </ul>
      )}

      {/* Metrics */}
      <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-4 lg:grid-cols-6">
        <Metric label="Events" value={String(m.totalEvents)} />
        <Metric
          label="Passes"
          value={
            m.passes > 0
              ? m.undecidedPasses === 0
                ? `${m.completedPasses}/${m.passes} (${pct(m.completedPasses / m.passes)})`
                : `${m.completedPasses}/${m.passes} · ${m.undecidedPasses} undecided`
              : "0"
          }
        />
        <Metric
          label="Progressive actions"
          value={m.missingSpatialData ? "Unavailable" : String(m.progressiveActions)}
        />
        <Metric
          label="Thirds entered"
          value={m.thirdsEntered == null ? "Unavailable" : String(m.thirdsEntered)}
        />
        <Metric
          label="Final-third entry"
          value={m.finalThirdEntry == null ? "Unavailable" : m.finalThirdEntry ? "Yes" : "No"}
        />
        <Metric label="Box entry" value={m.boxEntry == null ? "Unavailable" : m.boxEntry ? "Yes" : "No"} />
        <Metric label="Shots" value={`${m.shots}${m.goals > 0 ? ` · ${m.goals} goal${m.goals > 1 ? "s" : ""}` : ""}`} />
        <Metric
          label="Duration"
          value={m.timingReliable && m.durationSeconds != null ? `${Math.round(m.durationSeconds)}s` : "Unavailable"}
        />
      </div>
      {m.missingSpatialData && (
        <p className="text-[11px] text-muted-foreground">
          Some events in this sequence lack coordinates — spatial metrics are unavailable rather
          than estimated.
        </p>
      )}

      <p className="text-[11px] text-muted-foreground" data-testid="sequence-video-status">
        Video: {VIDEO_STATUS_LABEL[sequence.video.status]} ({sequence.video.eventsWithTiming} of{" "}
        {sequence.video.totalEvents} events timed)
        {" · "}Players involved: {sequence.players_involved.length > 0
          ? sequence.players_involved.map((id) => playerName(id)).join(", ")
          : "Not tagged"}
      </p>

      {/* Sequence-level actions + view toggle */}
      <div className="flex flex-wrap items-center gap-1">
        <Button
          size="sm"
          variant={view === "map" ? "default" : "outline"}
          className="h-7 text-xs"
          onClick={() => setView("map")}
          aria-pressed={view === "map"}
        >
          <MapIcon className="mr-1 h-3.5 w-3.5" /> Sequence map
        </Button>
        <Button
          size="sm"
          variant={view === "playlist" ? "default" : "outline"}
          className="h-7 text-xs"
          onClick={() => setView("playlist")}
          aria-pressed={view === "playlist"}
        >
          <ListVideo className="mr-1 h-3.5 w-3.5" /> Video playlist
        </Button>
        <Button
          size="sm"
          variant="outline"
          className="h-7 text-xs"
          disabled={!firstPlayable}
          onClick={() => firstPlayable && openClip(firstPlayable)}
          aria-label="Play sequence"
          title={
            firstPlayable
              ? "Play this sequence from its first timed event"
              : "No event in this sequence has a video timestamp"
          }
        >
          <Play className="mr-1 h-3.5 w-3.5" /> Play first event
        </Button>
        <Button
          size="sm"
          className="h-7 text-xs"
          disabled={!full.available}
          onClick={full.play}
          aria-label="Play full sequence"
          title={full.title}
        >
          <Play className="mr-1 h-3.5 w-3.5" /> Play full sequence
        </Button>
        <Button
          size="sm"
          variant={view === "playlists" ? "default" : "outline"}
          className="h-7 text-xs"
          onClick={() => setView("playlists")}
          aria-pressed={view === "playlists"}
          aria-label="Saved playlists"
        >
          <Save className="mr-1 h-3.5 w-3.5" /> Saved playlists
        </Button>
      </div>

      <div className="min-h-0 flex-1">
        {view === "map" ? (
          <div className="flex h-full min-h-0 flex-col gap-2">
            <SequencePitchMap
              sequence={sequence}
              events={events}
              mirrored={mirrored}
              selectedEventId={activeEventId}
              onSelectEvent={setActiveEventId}
              onPlayEvent={(e) => {
                if (clipStatus(e) === "ready") openClip(e);
              }}
              playerNameOf={(id) => playerName(id)}
              joinTolerance={PATH_JOIN_TOLERANCE}
            />
            <button
              type="button"
              onClick={() => setShowEvents((v) => !v)}
              aria-expanded={showEvents}
              className="flex w-fit items-center gap-1 text-[11px] font-medium text-muted-foreground hover:text-foreground"
            >
              {showEvents ? (
                <ChevronDown className="h-3.5 w-3.5" />
              ) : (
                <ChevronRight className="h-3.5 w-3.5" />
              )}
              {showEvents ? "Hide" : "Show"} the {events.length} events in this sequence
            </button>
            <ScrollArea className={cn("min-h-0 flex-1", !showEvents && "hidden")}>
              <div className="flex flex-col gap-1 pr-2">
                {events.map((e) => {
                  const status = clipStatus(e);
                  const label = EVENT_DEF_MAP[e.event_type]?.label ?? e.event_type.replace(/_/g, " ");
                  return (
                    <div
                      key={e.id}
                      className={cn(
                        "flex items-center gap-2 rounded-md border px-2 py-1.5 text-xs",
                        activeEventId === e.id && "border-primary bg-primary/5",
                      )}
                      onMouseEnter={() => setActiveEventId(e.id)}
                    >
                      <span className="tabular-nums text-muted-foreground">
                        {e.minute}:{String(e.second ?? 0).padStart(2, "0")}
                      </span>
                      <span className="font-medium">{label}</span>
                      {e.outcome && (
                        <span className="text-muted-foreground">({e.outcome.replace(/_/g, " ")})</span>
                      )}
                      <span className="truncate text-muted-foreground">
                        {playerName(e.player_id)}
                      </span>
                      <span className="ml-auto">
                        {status === "ready" ? (
                          <Button
                            size="sm"
                            variant="ghost"
                            className="h-6 px-1.5"
                            onClick={() => openClip(e)}
                            aria-label={`Play ${label} clip`}
                          >
                            <Play className="h-3.5 w-3.5" />
                          </Button>
                        ) : (
                          <span className="text-[10px] text-muted-foreground" title={clipStatusMessage(status)}>
                            No clip
                          </span>
                        )}
                      </span>
                    </div>
                  );
                })}
              </div>
            </ScrollArea>
          </div>
        ) : view === "playlist" ? (
          <VizPlaylist
            title={`SEQUENCE — ${SEQUENCE_TYPE_LABEL[sequence.sequence_type].toUpperCase()}`}
            events={events}
            roster={roster}
            matchLabel={matchLabel}
            activeId={activeEventId}
            onActivate={setActiveEventId}
          />
        ) : (
          <SequencePlaylistPanel
            matchId={matchId}
            matchLabel={matchLabel}
            sequence={sequence}
            sequenceEvents={events}
            selectedEvent={(activeEventId && eventsById.get(activeEventId)) || null}
            eventsById={eventsById}
          />
        )}
      </div>
    </div>
  );
}
