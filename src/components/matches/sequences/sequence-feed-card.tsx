import { useMemo, useState } from "react";
import { Play } from "lucide-react";

import type { OverlayEvent } from "@/components/matches/tagging/event-selection";
import type { RosterPlayer } from "@/components/matches/squad-picker";
import { useClipPlayer } from "@/components/matches/maps/video/clip-player-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EVENT_DEF_MAP } from "@/lib/matches/event-schema";
import {
  UNCLASSIFIED_REASON_LABEL,
  sequenceEnding,
  unclassifiedReason,
  type MatchSequence,
} from "@/lib/sequences";
import { useFullSequenceClip } from "./use-full-sequence-clip";
import {
  END_REASON_LABEL,
  PERIOD_LABEL,
  SEQUENCE_OUTCOME_LABEL,
  SEQUENCE_TYPE_LABEL,
} from "./sequence-labels";
import { SequencePitchMap } from "./sequence-pitch-map";

const THIRD_LABEL: Record<string, string> = {
  defensive: "defensive third",
  middle: "middle third",
  attacking: "final third",
  unknown: "unknown zone",
};

function clock(minute: number | null, second: number | null) {
  if (minute == null) return "—";
  return `${minute}:${String(second ?? 0).padStart(2, "0")}`;
}

function sequenceBrief(sequence: MatchSequence) {
  const start = THIRD_LABEL[sequence.metrics.startThird ?? "unknown"];
  const end = THIRD_LABEL[sequence.metrics.endThird ?? "unknown"];
  const development = sequence.metrics.boxEntry
    ? "reached the penalty area"
    : sequence.metrics.finalThirdEntry
      ? "reached the final third"
      : sequence.metrics.thirdsEntered && sequence.metrics.thirdsEntered > 0
        ? `progressed into the ${end}`
        : `finished in the ${end}`;
  return `${SEQUENCE_TYPE_LABEL[sequence.sequence_type]} from the ${start}; ${development}; ended with ${END_REASON_LABEL[sequence.end_reason].toLowerCase()}.`;
}

export function SequenceFeedCard({
  sequence,
  events,
  roster,
  mirrored,
}: {
  sequence: MatchSequence;
  events: OverlayEvent[];
  roster: Map<string, RosterPlayer>;
  mirrored: boolean;
}) {
  const [selectedEventId, setSelectedEventId] = useState<string | null>(null);
  const { openClip, clipStatus } = useClipPlayer();
  const firstPlayable = useMemo(
    () => events.find((event) => clipStatus(event) === "ready") ?? null,
    [events, clipStatus],
  );
  const playerName = (id: string) => roster.get(id)?.full_name ?? "Unknown player";
  const full = useFullSequenceClip(
    events,
    `Sequence #${sequence.index} · ${SEQUENCE_TYPE_LABEL[sequence.sequence_type]} → ${SEQUENCE_OUTCOME_LABEL[sequence.outcome]}`,
  );
  const unclassified = unclassifiedReason(sequence);
  const dataEnded = sequenceEnding(sequence) === "data_ends";

  return (
    <article
      className="@container group overflow-hidden rounded-lg border bg-card text-[13px] shadow-card transition-colors hover:border-primary/50"
      data-testid="sequence-feed-card"
    >
      <header className="space-y-1.5 border-b bg-muted/20 px-3 py-2.5">
        <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-2">
          <div className="flex min-w-0 flex-wrap items-center gap-1.5">
          <span className="text-xs font-semibold tabular-nums">#{sequence.index}</span>
          <Badge variant="secondary" className="h-5 px-1.5 text-[10px]">
            {SEQUENCE_TYPE_LABEL[sequence.sequence_type]}
          </Badge>
          <Badge variant="outline" className="h-5 px-1.5 text-[10px]">
            {SEQUENCE_OUTCOME_LABEL[sequence.outcome]}
          </Badge>
          <span className="text-[11px] text-muted-foreground tabular-nums">
            {PERIOD_LABEL[sequence.period] ?? sequence.period} · {clock(sequence.start_time.minute, sequence.start_time.second)}–{clock(sequence.end_time.minute, sequence.end_time.second)}
          </span>
          </div>
          <Button
            size="sm"
            variant="outline"
            className="h-7 shrink-0 px-2.5 text-[11px]"
            disabled={!full.available && !firstPlayable}
            title={full.available ? full.title : "Play from the first timed event"}
            onClick={() => (full.available ? full.play() : firstPlayable && openClip(firstPlayable))}
          >
            <Play className="mr-1 h-3 w-3" /> {full.available ? "Play full" : "Play"}
          </Button>
        </div>
        <p className="text-xs font-semibold leading-snug">{sequenceBrief(sequence)}</p>
        {(unclassified || dataEnded || !sequence.startKnown) && (
          <div className="flex flex-wrap gap-1">
            {!sequence.startKnown && (
              <Badge variant="outline" className="h-5 px-1.5 text-[10px] font-normal">
                Start not tagged
              </Badge>
            )}
            {dataEnded && (
              <Badge variant="outline" className="h-5 px-1.5 text-[10px] font-normal">
                Incomplete — tagging ended
              </Badge>
            )}
            {unclassified && (
              <Badge variant="outline" className="h-5 px-1.5 text-[10px] font-normal">
                Unclassified: {UNCLASSIFIED_REASON_LABEL[unclassified]}
              </Badge>
            )}
          </div>
        )}
        <div className="flex flex-wrap gap-x-3 gap-y-0.5 text-[11px] text-muted-foreground">
          <span className="truncate">
            {sequence.players_involved.length > 0
              ? sequence.players_involved.map(playerName).join(" → ")
              : "Players not tagged"}
          </span>
          <span>{sequence.metrics.completedPasses}/{sequence.metrics.passes} passes</span>
          <span>{sequence.event_count} actions</span>
          <span>{sequence.video.eventsWithTiming}/{sequence.video.totalEvents} video</span>
        </div>
        <div className="hidden line-clamp-2 text-[10px] leading-4 text-muted-foreground/80 @2xl:block">
          {events.map((event, index) => (
            <span key={event.id}>
              {index > 0 ? " → " : ""}
              {EVENT_DEF_MAP[event.event_type]?.label ?? event.event_type.replace(/_/g, " ")} · {playerName(event.player_id ?? "")}
            </span>
          ))}
        </div>
      </header>
      <div className="p-2">
        <SequencePitchMap
          sequence={sequence}
          events={events}
          mirrored={mirrored}
          selectedEventId={selectedEventId}
          onSelectEvent={setSelectedEventId}
          onPlayEvent={(event) => {
            if (clipStatus(event) === "ready") openClip(event);
          }}
          playerNameOf={playerName}
        />
      </div>
    </article>
  );
}