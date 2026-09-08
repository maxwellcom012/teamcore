import { useMemo, useState } from "react";
import { Play } from "lucide-react";

import type { OverlayEvent } from "@/components/matches/tagging/event-selection";
import type { RosterPlayer } from "@/components/matches/squad-picker";
import { useClipPlayer } from "@/components/matches/maps/video/clip-player-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EVENT_DEF_MAP } from "@/lib/matches/event-schema";
import type { MatchSequence } from "@/lib/sequences";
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

  return (
    <article className="overflow-hidden rounded-lg border bg-card" data-testid="sequence-feed-card">
      <header className="space-y-2 border-b px-4 py-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-semibold tabular-nums">Sequence #{sequence.index}</span>
          <Badge variant="secondary">{SEQUENCE_TYPE_LABEL[sequence.sequence_type]}</Badge>
          <Badge variant="outline">{SEQUENCE_OUTCOME_LABEL[sequence.outcome]}</Badge>
          <span className="text-xs text-muted-foreground tabular-nums">
            {PERIOD_LABEL[sequence.period] ?? sequence.period} · {clock(sequence.start_time.minute, sequence.start_time.second)}–{clock(sequence.end_time.minute, sequence.end_time.second)}
          </span>
          <Button
            size="sm"
            variant="outline"
            className="ml-auto h-7 text-xs"
            disabled={!firstPlayable}
            onClick={() => firstPlayable && openClip(firstPlayable)}
          >
            <Play className="mr-1 h-3.5 w-3.5" /> Play
          </Button>
        </div>
        <p className="text-sm font-medium">{sequenceBrief(sequence)}</p>
        <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
          <span>
            Players: {sequence.players_involved.length > 0
              ? sequence.players_involved.map(playerName).join(" → ")
              : "Not tagged"}
          </span>
          <span>{sequence.metrics.completedPasses}/{sequence.metrics.passes} completed passes</span>
          <span>{sequence.event_count} actions</span>
          <span>{sequence.video.eventsWithTiming}/{sequence.video.totalEvents} video moments</span>
        </div>
        <div className="flex flex-wrap gap-1 text-[11px] text-muted-foreground">
          {events.map((event, index) => (
            <span key={event.id}>
              {index > 0 ? " → " : ""}
              {EVENT_DEF_MAP[event.event_type]?.label ?? event.event_type.replace(/_/g, " ")} · {playerName(event.player_id ?? "")}
            </span>
          ))}
        </div>
      </header>
      <div className="p-3">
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