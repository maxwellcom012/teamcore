// Filter bar for the Sequence Workspace (Phase 7.8). Pure controlled UI: every
// control maps 1:1 onto the engine's `SequenceFilter`. No filtering logic and
// no category the engine cannot express lives here.

import { Button } from "@/components/ui/button";
import { Toggle } from "@/components/ui/toggle";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type {
  PitchChannel,
  SequenceFilter,
  SequenceOutcome,
  SequenceType,
  SequenceVideoStatus,
} from "@/lib/sequences";
import type { MatchPeriod, PitchThird } from "@/lib/pitch-orientation";
import { PERIOD_LABEL, SEQUENCE_OUTCOME_LABEL, SEQUENCE_TYPE_LABEL } from "./sequence-labels";

const ALL_PERIODS: MatchPeriod[] = [
  "first_half",
  "second_half",
  "extra_time_first",
  "extra_time_second",
];

/** Where the possession began — pitch third, or how it began (restart/regain). */
export const START_OPTIONS = [
  { value: "third:defensive", label: "Goalkeeper / defensive third" },
  { value: "third:middle", label: "Middle third" },
  { value: "third:attacking", label: "Final third" },
  { value: "restart", label: "Restart" },
  { value: "regain", label: "Regain" },
] as const;

/** Sequence types the analyst asks for, mapped to engine types. */
export const TYPE_OPTIONS: { value: string; label: string; types: SequenceType[] }[] = [
  { value: "build_up", label: "Build-up", types: ["build_up", "gk_build_up"] },
  {
    value: "midfield_progression",
    label: SEQUENCE_TYPE_LABEL.midfield_progression,
    types: ["midfield_progression"],
  },
  {
    value: "final_third_attack",
    label: SEQUENCE_TYPE_LABEL.final_third_attack,
    types: ["final_third_attack"],
  },
  { value: "direct_attack", label: SEQUENCE_TYPE_LABEL.direct_attack, types: ["direct_attack"] },
  {
    value: "transition",
    label: "Transition",
    types: ["transition_to_attack", "regain_to_attack"],
  },
  { value: "unclassified", label: "Unclassified", types: ["unclassified"] },
];

/** Outcomes, mapped to engine outcomes (grouped where the ask groups them). */
export const OUTCOME_OPTIONS: { value: string; label: string; outcomes: SequenceOutcome[] }[] = [
  { value: "goal", label: "Goal", outcomes: ["goal"] },
  { value: "shot_on_target", label: "Shot on target", outcomes: ["shot_on_target"] },
  { value: "shot", label: "Shot", outcomes: ["shot", "shot_on_target", "goal"] },
  { value: "box_entry", label: "Box entry", outcomes: ["box_entry"] },
  { value: "final_third_entry", label: "Final-third entry", outcomes: ["final_third_entry"] },
  { value: "progression", label: "Progression", outcomes: ["progression"] },
  { value: "retained_stopped", label: "Retained / stopped", outcomes: ["retained", "stopped"] },
  { value: "turnover", label: "Turnover", outcomes: ["turnover"] },
  { value: "offside", label: "Offside", outcomes: ["offside"] },
  { value: "foul", label: "Foul", outcomes: ["foul"] },
  {
    value: "other_negative",
    label: "Other negative",
    outcomes: ["unsuccessful_final_action"],
  },
];

export type SequenceCharacteristic =
  | "events5"
  | "passes5"
  | "final_third_entry"
  | "box_entry"
  | "shot"
  | "goal"
  | "transition"
  | "restart_build_up";

export const CHARACTERISTIC_OPTIONS: { value: SequenceCharacteristic; label: string }[] = [
  { value: "events5", label: "5+ events" },
  { value: "passes5", label: "5+ passes" },
  { value: "final_third_entry", label: "Final-third entry" },
  { value: "box_entry", label: "Box entry" },
  { value: "shot", label: "Shot" },
  { value: "goal", label: "Goal" },
  { value: "transition", label: "Transition" },
  { value: "restart_build_up", label: "Restart build-up" },
];

const VIDEO_OPTIONS: { value: string; label: string; status: SequenceVideoStatus }[] = [
  { value: "available", label: "Full sequence available", status: "available" },
  { value: "incomplete", label: "Partial timing", status: "incomplete" },
  { value: "unavailable", label: "Video unavailable", status: "unavailable" },
];

export interface SequenceFilterState {
  period: string;
  start: string;
  type: string;
  outcome: string;
  player: string;
  video: string;
  characteristics: SequenceCharacteristic[];
  /** Entry-channel drill-down: "all" | "final_third:<channel>" | "box:<channel>". */
  channel?: string;
}

export const EMPTY_FILTER_STATE: SequenceFilterState = {
  period: "all",
  start: "all",
  type: "all",
  outcome: "all",
  player: "all",
  video: "all",
  characteristics: [],
};

export function toSequenceFilter(state: SequenceFilterState): SequenceFilter {
  const f: SequenceFilter = {};
  if (state.period !== "all") f.periods = [state.period as MatchPeriod];

  if (state.start.startsWith("third:")) {
    f.startThirds = [state.start.slice("third:".length) as PitchThird];
  } else if (state.start === "restart") {
    f.restartOnly = true;
  } else if (state.start === "regain") {
    f.regainOnly = true;
  }

  const type = TYPE_OPTIONS.find((t) => t.value === state.type);
  if (type) f.types = type.types;

  const outcome = OUTCOME_OPTIONS.find((o) => o.value === state.outcome);
  if (outcome) f.outcomes = outcome.outcomes;

  if (state.player !== "all") {
    f.playerIds = [state.player];
    f.playerInvolvement = "any";
  }

  const video = VIDEO_OPTIONS.find((v) => v.value === state.video);
  if (video) f.videoStatuses = [video.status];

  for (const c of state.characteristics) {
    switch (c) {
      case "events5":
        f.minEvents = Math.max(f.minEvents ?? 0, 5);
        break;
      case "passes5":
        f.minPasses = Math.max(f.minPasses ?? 0, 5);
        break;
      case "final_third_entry":
        f.finalThirdEntry = true;
        break;
      case "box_entry":
        f.boxEntry = true;
        break;
      case "shot":
        f.withShot = true;
        break;
      case "goal":
        f.withGoal = true;
        break;
      case "transition":
        f.types = ["transition_to_attack", "regain_to_attack"];
        break;
      case "restart_build_up":
        f.types = ["restart_build_up"];
        break;
    }
  }
  if (state.channel && state.channel !== "all") {
    const [kind, ch] = state.channel.split(":") as [string, PitchChannel];
    if (kind === "final_third") f.finalThirdChannels = [ch];
    else if (kind === "box") f.boxChannels = [ch];
  }
  return f;
}

/** Quick coach presets — shortcuts that only set existing filter fields. */
export const QUICK_PRESETS: { value: string; label: string; patch: Partial<SequenceFilterState> }[] = [
  { value: "all", label: "All", patch: {} },
  { value: "build_up", label: "Build-up", patch: { type: "build_up" } },
  { value: "transition", label: "Transition", patch: { type: "transition" } },
  { value: "direct_attack", label: "Direct attack", patch: { type: "direct_attack" } },
  { value: "final_third_entry", label: "Final-third entry", patch: { characteristics: ["final_third_entry"] } },
  { value: "box_entry", label: "Box entry", patch: { characteristics: ["box_entry"] } },
  { value: "shots", label: "Shots", patch: { characteristics: ["shot"] } },
  { value: "goals", label: "Goals", patch: { characteristics: ["goal"] } },
  { value: "turnovers", label: "Turnovers", patch: { outcome: "turnover" } },
];

/** Applies a preset while keeping the period and player context. */
export function applyQuickPreset(state: SequenceFilterState, value: string): SequenceFilterState {
  const preset = QUICK_PRESETS.find((p) => p.value === value);
  return {
    ...EMPTY_FILTER_STATE,
    period: state.period,
    player: state.player,
    ...(preset?.patch ?? {}),
  };
}

/** Which preset (if any) the current state exactly equals. */
export function activeQuickPreset(state: SequenceFilterState): string | null {
  for (const p of QUICK_PRESETS) {
    const candidate = applyQuickPreset(state, p.value);
    if (JSON.stringify(candidate) === JSON.stringify({ ...state, channel: state.channel ?? undefined }))
      return p.value;
    if (JSON.stringify(candidate) === JSON.stringify(state)) return p.value;
  }
  return null;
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
  /** Distinct players involved in the match's sequences. */
  players: { id: string; name: string }[];
}) {
  const set = (patch: Partial<SequenceFilterState>) => onChange({ ...state, ...patch });
  const toggleCharacteristic = (c: SequenceCharacteristic) =>
    set({
      characteristics: state.characteristics.includes(c)
        ? state.characteristics.filter((x) => x !== c)
        : [...state.characteristics, c],
    });

  return (
    <div className="flex flex-col gap-4" data-testid="sequence-filters">
      <div className="flex items-center justify-between border-b border-border/60 pb-3">
        <span className="font-display text-lg uppercase tracking-wide text-foreground">
          Filter parameters
        </span>
        {isFilterActive(state) && (
          <Button
            variant="ghost"
            size="sm"
            className="h-6 px-2 text-[11px]"
            onClick={() => onChange(EMPTY_FILTER_STATE)}
          >
            Clear
          </Button>
        )}
      </div>

      <div className="flex flex-col gap-3.5">
        <label className="flex flex-col gap-1">
          <span className="text-[11px] text-muted-foreground">Period</span>
          <Select value={state.period} onValueChange={(v) => set({ period: v })}>
            <SelectTrigger className="h-8 w-full text-xs">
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
        </label>

        <label className="flex flex-col gap-1">
          <span className="text-[11px] text-muted-foreground">Start</span>
          <Select value={state.start} onValueChange={(v) => set({ start: v })}>
            <SelectTrigger className="h-8 w-full text-xs">
              <SelectValue placeholder="Start" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Any start</SelectItem>
              <SelectGroup>
                <SelectLabel>Start zone</SelectLabel>
                {START_OPTIONS.filter((o) => o.value.startsWith("third:")).map((o) => (
                  <SelectItem key={o.value} value={o.value}>
                    {o.label}
                  </SelectItem>
                ))}
              </SelectGroup>
              <SelectGroup>
                <SelectLabel>How it started</SelectLabel>
                {START_OPTIONS.filter((o) => !o.value.startsWith("third:")).map((o) => (
                  <SelectItem key={o.value} value={o.value}>
                    {o.label}
                  </SelectItem>
                ))}
              </SelectGroup>
            </SelectContent>
          </Select>
        </label>

        <label className="flex flex-col gap-1">
          <span className="text-[11px] text-muted-foreground">Sequence type</span>
          <Select value={state.type} onValueChange={(v) => set({ type: v })}>
            <SelectTrigger className="h-8 w-full text-xs">
              <SelectValue placeholder="Type" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All types</SelectItem>
              {TYPE_OPTIONS.map((t) => (
                <SelectItem key={t.value} value={t.value}>
                  {t.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </label>

        <label className="flex flex-col gap-1">
          <span className="text-[11px] text-muted-foreground">Outcome</span>
          <Select value={state.outcome} onValueChange={(v) => set({ outcome: v })}>
            <SelectTrigger className="h-8 w-full text-xs">
              <SelectValue placeholder="Outcome" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All outcomes</SelectItem>
              {OUTCOME_OPTIONS.map((o) => (
                <SelectItem key={o.value} value={o.value}>
                  {o.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </label>

        <label className="flex flex-col gap-1">
          <span className="text-[11px] text-muted-foreground">Player</span>
          <Select value={state.player} onValueChange={(v) => set({ player: v })}>
            <SelectTrigger className="h-8 w-full text-xs">
              <SelectValue placeholder="Player" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Any player</SelectItem>
              {players.map((p) => (
                <SelectItem key={p.id} value={p.id}>
                  {p.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </label>

        <label className="flex flex-col gap-1">
          <span className="text-[11px] text-muted-foreground">Video</span>
          <Select value={state.video} onValueChange={(v) => set({ video: v })}>
            <SelectTrigger className="h-8 w-full text-xs">
              <SelectValue placeholder="Video" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Any video state</SelectItem>
              {VIDEO_OPTIONS.map((v) => (
                <SelectItem key={v.value} value={v.value}>
                  {v.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </label>
      </div>

      <div className="flex flex-col gap-1.5">
        <span className="text-[11px] text-muted-foreground">Characteristics</span>
        <div className="flex flex-wrap gap-1.5">
          {CHARACTERISTIC_OPTIONS.map((c) => (
            <Toggle
              key={c.value}
              size="sm"
              variant="outline"
              className="h-7 px-2 text-[11px]"
              pressed={state.characteristics.includes(c.value)}
              onPressedChange={() => toggleCharacteristic(c.value)}
            >
              {c.label}
            </Toggle>
          ))}
        </div>
      </div>
    </div>
  );
}
