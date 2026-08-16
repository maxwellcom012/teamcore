// Spatial aggregations that back the Live Analysis tactical map cards.
// Everything here is derived only from live_analysis_* rows.

import {
  CHANNELS,
  channelFromY,
  type LiveChannel,
  type LiveEventRow,
  type LiveEventType,
  type LiveOutcome,
  type LiveSequenceRow,
} from "./taxonomy";
import { inScope, type ResultScope } from "./results";
import { isSuccessfulSequence, toBuildUpSequence, type BuildUpSequence } from "./sequence-passes";

export type ChannelCell = {
  channel: LiveChannel;
  entries: number;
  boxEntries: number;
  chances: number;
  shots: number;
  goals: number;
  successful: number;
  unsuccessful: number;
  share: number | null;
};

const DANGER_OUTCOMES: LiveOutcome[] = ["chance", "shot", "goal"];

const OPPONENT_ENTRY_OUTCOMES: LiveOutcome[] = [
  "opponent_entry",
  "opponent_box_entry",
  "opponent_final_third_entry",
  "opponent_broke_line",
  "opponent_progression",
  "opponent_escaped",
];

export type ChannelInput = {
  channel: LiveChannel | null;
  outcome: LiveOutcome | null;
  successful: boolean;
  boxEntry: boolean;
};

export function buildChannelCells(rows: ChannelInput[]): ChannelCell[] {
  const cells = CHANNELS.map((channel) => {
    const inCh = rows.filter((r) => r.channel === channel);
    return {
      channel,
      entries: inCh.length,
      boxEntries: inCh.filter((r) => r.boxEntry).length,
      chances: inCh.filter((r) => r.outcome === "chance").length,
      shots: inCh.filter((r) => r.outcome === "shot").length,
      goals: inCh.filter((r) => r.outcome === "goal").length,
      successful: inCh.filter((r) => r.successful).length,
      unsuccessful: inCh.filter((r) => !r.successful).length,
      share: null as number | null,
    };
  });
  const total = cells.reduce((s, c) => s + c.entries, 0);
  return cells.map((c) => ({
    ...c,
    share: total > 0 ? Math.round((c.entries / total) * 100) : null,
  }));
}

export function dangerScore(c: ChannelCell): number {
  return c.goals * 4 + c.shots * 2 + c.chances * 2 + c.boxEntries;
}

export function topChannel(
  cells: ChannelCell[],
  score: (c: ChannelCell) => number,
): ChannelCell | null {
  return cells.reduce<ChannelCell | null>(
    (best, c) => (score(c) === 0 ? best : best === null || score(c) > score(best) ? c : best),
    null,
  );
}

/** Our attacking actions per channel: build-ups (by end channel) + attacking events. */
export function attackingChannelCells(
  events: LiveEventRow[],
  sequences: BuildUpSequence[],
): ChannelCell[] {
  const fromSeq: ChannelInput[] = sequences.map((s) => ({
    channel: s.endChannel ?? s.startChannel,
    outcome: s.outcome,
    successful: isSuccessfulSequence(s.outcome),
    boxEntry: s.outcome === "box_entry",
  }));
  const fromEvents: ChannelInput[] = events
    .filter((e) => e.phase === "offensive")
    .map((e) => ({
      channel: e.channel ?? channelFromY(e.y),
      outcome: e.outcome,
      successful: !!e.outcome && !["lost_possession", "opponent_interception"].includes(e.outcome),
      boxEntry: e.event_type === "box_entry" || e.outcome === "box_entry",
    }));
  return buildChannelCells([...fromSeq, ...fromEvents]);
}

/** Opposition attacks against us, taken from our defensive-phase tagging. */
export function defensiveChannelCells(events: LiveEventRow[]): ChannelCell[] {
  const rows: ChannelInput[] = events
    .filter((e) => e.phase === "defensive")
    .map((e) => ({
      channel: e.channel ?? channelFromY(e.y),
      outcome: e.outcome,
      successful:
        !!e.outcome &&
        [
          "regain",
          "forced_turnover",
          "forced_long_ball",
          "forced_backward_pass",
          "blocked_progression",
          "prevented_progression",
        ].includes(e.outcome),
      boxEntry: e.outcome === "opponent_box_entry",
    }))
    .filter(
      (r) =>
        !!r.outcome &&
        (OPPONENT_ENTRY_OUTCOMES.includes(r.outcome) ||
          DANGER_OUTCOMES.includes(r.outcome) ||
          r.successful),
    );
  return buildChannelCells(rows);
}

export type PlayerImpact = {
  playerId: string;
  buildUpInvolvements: number;
  progressions: number;
  pressActions: number;
  pressRegains: number;
  recoveries: number;
  losses: number;
  defensiveProblems: number;
};

/** Only players with tagged evidence appear. */
export function playerImpacts(
  events: LiveEventRow[],
  sequences: BuildUpSequence[],
): PlayerImpact[] {
  const map = new Map<string, PlayerImpact>();
  const get = (id: string) => {
    let v = map.get(id);
    if (!v) {
      v = {
        playerId: id,
        buildUpInvolvements: 0,
        progressions: 0,
        pressActions: 0,
        pressRegains: 0,
        recoveries: 0,
        losses: 0,
        defensiveProblems: 0,
      };
      map.set(id, v);
    }
    return v;
  };

  for (const s of sequences) {
    const ok = isSuccessfulSequence(s.outcome);
    const involved = new Set(s.routeIds.filter((i): i is string => !!i));
    for (const id of involved) {
      const p = get(id);
      p.buildUpInvolvements += 1;
      if (ok) p.progressions += 1;
    }
    if (!ok) {
      const lastPass = s.passes[s.passes.length - 1];
      const culprit = lastPass?.passerId;
      if (culprit) get(culprit).losses += 1;
    }
  }

  for (const e of events) {
    if (!e.player_id) continue;
    const p = get(e.player_id);
    if (e.event_type === "high_press") {
      p.pressActions += 1;
      if (e.outcome === "regain" || e.outcome === "forced_turnover") p.pressRegains += 1;
    }
    if (e.outcome === "regain" || e.outcome === "forced_turnover") p.recoveries += 1;
    if (e.outcome === "lost_possession" || e.outcome === "opponent_interception") p.losses += 1;
    if (
      e.phase === "defensive" &&
      !!e.outcome &&
      (OPPONENT_ENTRY_OUTCOMES.includes(e.outcome) || DANGER_OUTCOMES.includes(e.outcome))
    ) {
      p.defensiveProblems += 1;
    }
  }
  return [...map.values()];
}

export function scopeSequences(
  sequences: LiveSequenceRow[],
  scope: ResultScope,
): BuildUpSequence[] {
  return sequences.filter((s) => inScope(s.period, scope)).map(toBuildUpSequence);
}

export function scopeEvents(events: LiveEventRow[], scope: ResultScope): LiveEventRow[] {
  return events.filter((e) => inScope(e.period, scope));
}

export function eventsOfType(events: LiveEventRow[], type: LiveEventType): LiveEventRow[] {
  return events.filter((e) => e.event_type === type);
}

export function isPositiveOutcome(o: LiveOutcome | null): boolean {
  return (
    !!o &&
    [
      "regain",
      "forced_turnover",
      "forced_long_ball",
      "forced_backward_pass",
      "blocked_progression",
      "prevented_progression",
      "second_ball_won",
      "progression",
      "progressed_zone_2",
      "final_third_entry",
      "box_entry",
      "chance",
      "shot",
      "goal",
    ].includes(o)
  );
}

export function isDangerAgainstUs(o: LiveOutcome | null): boolean {
  return !!o && (DANGER_OUTCOMES.includes(o) || OPPONENT_ENTRY_OUTCOMES.includes(o));
}
