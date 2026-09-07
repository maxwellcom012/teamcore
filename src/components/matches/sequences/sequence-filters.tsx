// Filter bar for the Sequence Workspace. Pure controlled UI: every control
// maps 1:1 onto the engine's `SequenceFilter`; no filtering logic lives here.

import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type {
  SequenceConfidence,
  SequenceFilter,
  SequenceOutcome,
  SequenceType,
} from "@/lib/sequences";
import type { MatchPeriod } from "@/lib/pitch-orientation";
import {
  CONFIDENCE_LABEL,
  PERIOD_LABEL,
  SEQUENCE_OUTCOME_LABEL,
  SEQUENCE_TYPE_LABEL,
} from "./sequence-labels";

const ALL_PERIODS: MatchPeriod[] = [
  "first_half",
  "second_half",
  "extra_time_first",
  "extra_time_second",
];

export interface SequenceFilterState {
  period: string;
  type: string;
  outcome: string;
  confidence: string;
  player: string;
  video: string; // all | available
  shot: string; // all | shot | goal
  minEvents: number;
}

export const EMPTY_FILTER_STATE: SequenceFilterState = {
  period: "all",
  type: "all",
  outcome: "all",
  confidence: "all",
  player: "all",
  video: "all",
  shot: "all",
  minEvents: 0,
};

export function toSequenceFilter(state: SequenceFilterState): SequenceFilter {
  const f: SequenceFilter = {};
  if (state.period !== "all") f.periods = [state.period as MatchPeriod];
  if (state.type !== "all") f.types = [state.type as SequenceType];
  if (state.outcome !== "all") f.outcomes = [state.outcome as SequenceOutcome];
  if (state.confidence !== "all") f.confidences = [state.confidence as SequenceConfidence];
  if (state.player !== "all") {
    f.playerIds = [state.player];
    f.playerInvolvement = "any";
  }
  if (state.video === "available") f.videoAvailable = true;
  if (state.shot === "shot") f.withShot = true;
  if (state.shot === "goal") f.withGoal = true;
  if (state.minEvents > 0) f.minEvents = state.minEvents;
  return f;
}

export function isFilterActive(state: SequenceFilterState): boolean {
  return JSON.stringify(state) !== JSON.stringify(EMPTY_FILTER_STATE);
}

export function SequenceFilters({
  state,
  onChange,
  players,
}: {
  state: SequenceFilterState;
  onChange: (s: SequenceFilterState) => void;
  /** Distinct players involved in the filtered match's sequences. */
  players: { id: string; name: string }[];
}) {
  const set = (patch: Partial<SequenceFilterState>) => onChange({ ...state, ...patch });
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Select value={state.period} onValueChange={(v) => set({ period: v })}>
        <SelectTrigger className="h-8 w-[130px] text-xs">
          <SelectValue placeholder="Period" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="all">All periods</SelectItem>
          {ALL_PERIODS.map((p) => (
            <SelectItem key={p} value={p}>
              {PERIOD_LABEL[p]}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      <Select value={state.type} onValueChange={(v) => set({ type: v })}>
        <SelectTrigger className="h-8 w-[170px] text-xs">
          <SelectValue placeholder="Type" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="all">All types</SelectItem>
          {Object.entries(SEQUENCE_TYPE_LABEL).map(([v, l]) => (
            <SelectItem key={v} value={v}>
              {l}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      <Select value={state.outcome} onValueChange={(v) => set({ outcome: v })}>
        <SelectTrigger className="h-8 w-[170px] text-xs">
          <SelectValue placeholder="Outcome" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="all">All outcomes</SelectItem>
          {Object.entries(SEQUENCE_OUTCOME_LABEL).map(([v, l]) => (
            <SelectItem key={v} value={v}>
              {l}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      <Select value={state.confidence} onValueChange={(v) => set({ confidence: v })}>
        <SelectTrigger className="h-8 w-[140px] text-xs">
          <SelectValue placeholder="Confidence" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="all">All confidence</SelectItem>
          {Object.entries(CONFIDENCE_LABEL).map(([v, l]) => (
            <SelectItem key={v} value={v}>
              {l}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      <Select value={state.player} onValueChange={(v) => set({ player: v })}>
        <SelectTrigger className="h-8 w-[160px] text-xs">
          <SelectValue placeholder="Player" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="all">All players</SelectItem>
          {players.map((p) => (
            <SelectItem key={p.id} value={p.id}>
              {p.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      <Select value={state.video} onValueChange={(v) => set({ video: v })}>
        <SelectTrigger className="h-8 w-[130px] text-xs">
          <SelectValue placeholder="Video" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="all">Any video</SelectItem>
          <SelectItem value="available">Video available</SelectItem>
        </SelectContent>
      </Select>

      <Select value={state.shot} onValueChange={(v) => set({ shot: v })}>
        <SelectTrigger className="h-8 w-[120px] text-xs">
          <SelectValue placeholder="End" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="all">Any ending</SelectItem>
          <SelectItem value="shot">With shot</SelectItem>
          <SelectItem value="goal">With goal</SelectItem>
        </SelectContent>
      </Select>

      <Select
        value={String(state.minEvents)}
        onValueChange={(v) => set({ minEvents: Number(v) })}
      >
        <SelectTrigger className="h-8 w-[130px] text-xs">
          <SelectValue placeholder="Length" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="0">Any length</SelectItem>
          <SelectItem value="3">3+ events</SelectItem>
          <SelectItem value="5">5+ events</SelectItem>
          <SelectItem value="8">8+ events</SelectItem>
        </SelectContent>
      </Select>

      {isFilterActive(state) && (
        <Button variant="ghost" size="sm" className="h-8 text-xs" onClick={() => onChange(EMPTY_FILTER_STATE)}>
          Clear filters
        </Button>
      )}
    </div>
  );
}
