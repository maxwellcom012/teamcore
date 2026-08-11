// Deterministic Live Analysis results. Every number here is derived only from
// Live Analysis events and sequences — never from match_events or match stats.

import {
  CHANNELS,
  type LiveChannel,
  type LiveEventRow,
  type LiveOutcome,
  type LivePeriod,
  type LiveSequenceRow,
} from "./taxonomy";

export type ResultScope = "first_half" | "second_half" | "full_match";

export function inScope(period: LivePeriod, scope: ResultScope): boolean {
  if (scope === "full_match") return true;
  return period === scope;
}

const SUCCESS_OUTCOMES: LiveOutcome[] = [
  "progressed_zone_2",
  "progression",
  "final_third_entry",
  "box_entry",
  "chance",
  "shot",
  "goal",
];

const LOSS_OUTCOMES: LiveOutcome[] = [
  "lost_possession",
  "opponent_interception",
  "press_broke_build_up",
];

const OPPONENT_ENTRY_OUTCOMES: LiveOutcome[] = [
  "opponent_entry",
  "opponent_box_entry",
  "opponent_final_third_entry",
  "opponent_broke_line",
];

function pct(part: number, total: number): number | null {
  return total > 0 ? Math.round((part / total) * 100) : null;
}

export type ChannelRow = {
  channel: LiveChannel;
  entries: number;
  chances: number;
  shots: number;
  goals: number;
  share: number | null;
};

export type LiveResults = {
  attack: {
    buildUps: number;
    successfulBuildUps: number;
    progressionPct: number | null;
    finalThirdEntries: number;
    boxEntries: number;
    chances: number;
    shots: number;
    goals: number;
    losses: number;
    mainBreakdown: string | null;
    bestRoute: string | null;
    mostFrequentRoute: string | null;
    mostFrequentBreakdownPoint: string | null;
    mostCommonCombination: string | null;
  };
  defence: {
    highPress: number;
    pressRegains: number;
    forcedLongBalls: number;
    pressSuccessPct: number | null;
    midBlock: number;
    lowBlock: number;
    directBalls: number;
    secondBallsWon: number;
    secondBallsLost: number;
    opponentEntries: number;
    opponentChances: number;
    opponentShots: number;
    opponentGoals: number;
    mainProblem: LiveChannel | null;
  };
  channelsFor: ChannelRow[];
  channelsAgainst: ChannelRow[];
  dominantChannelFor: LiveChannel | null;
  problemChannelAgainst: LiveChannel | null;
  positives: string[];
  problems: string[];
  totalEvents: number;
  totalSequences: number;
};

function channelTable(
  rows: { channel: LiveChannel | null; outcome: LiveOutcome | null }[],
): ChannelRow[] {
  const table = CHANNELS.map((channel) => {
    const inChannel = rows.filter((r) => r.channel === channel);
    return {
      channel,
      entries: inChannel.length,
      chances: inChannel.filter((r) => r.outcome === "chance").length,
      shots: inChannel.filter((r) => r.outcome === "shot").length,
      goals: inChannel.filter((r) => r.outcome === "goal").length,
      share: null as number | null,
    };
  });
  const total = table.reduce((s, r) => s + r.entries, 0);
  return table.map((r) => ({ ...r, share: pct(r.entries, total) }));
}

function top<T extends string>(counts: Map<T, number>): T | null {
  let best: T | null = null;
  let bestN = 0;
  for (const [k, n] of counts) {
    if (n > bestN) {
      best = k;
      bestN = n;
    }
  }
  return best;
}

export function computeLiveResults(
  events: LiveEventRow[],
  sequences: LiveSequenceRow[],
  scope: ResultScope,
  playerLabel: (playerId: string | null) => string,
): LiveResults {
  const ev = events.filter((e) => inScope(e.period, scope));
  const seq = sequences.filter((s) => inScope(s.period, scope));

  // ---------- Build-ups (sequences) ----------
  const buildUps = seq.length;
  const successful = seq.filter((s) => s.outcome && SUCCESS_OUTCOMES.includes(s.outcome)).length;
  const finalThird = seq.filter(
    (s) => s.outcome === "final_third_entry" || s.outcome === "box_entry",
  ).length;
  const boxEntriesSeq = seq.filter((s) => s.outcome === "box_entry").length;
  const seqChances = seq.filter((s) => s.outcome === "chance").length;
  const seqShots = seq.filter((s) => s.outcome === "shot").length;
  const seqGoals = seq.filter((s) => s.outcome === "goal").length;
  const losses = seq.filter((s) => s.outcome && LOSS_OUTCOMES.includes(s.outcome)).length;

  const routeOf = (s: LiveSequenceRow) =>
    s.steps
      .slice()
      .sort((a, b) => a.sequence_index - b.sequence_index)
      .map((st) => playerLabel(st.player_id))
      .join(" → ");

  const routeCounts = new Map<string, number>();
  const successRouteCounts = new Map<string, number>();
  const breakdownCounts = new Map<string, number>();
  const comboCounts = new Map<string, number>();
  for (const s of seq) {
    const route = routeOf(s);
    if (route) routeCounts.set(route, (routeCounts.get(route) ?? 0) + 1);
    if (s.outcome && SUCCESS_OUTCOMES.includes(s.outcome) && route) {
      successRouteCounts.set(route, (successRouteCounts.get(route) ?? 0) + 1);
    }
    if (s.outcome && LOSS_OUTCOMES.includes(s.outcome)) {
      const last = s.steps.slice().sort((a, b) => b.sequence_index - a.sequence_index)[0];
      if (last) {
        const label = playerLabel(last.player_id);
        breakdownCounts.set(label, (breakdownCounts.get(label) ?? 0) + 1);
      }
    }
    const ordered = s.steps.slice().sort((a, b) => a.sequence_index - b.sequence_index);
    for (let i = 1; i < ordered.length; i++) {
      const combo = `${playerLabel(ordered[i - 1]!.player_id)} → ${playerLabel(ordered[i]!.player_id)}`;
      comboCounts.set(combo, (comboCounts.get(combo) ?? 0) + 1);
    }
  }

  // ---------- Single events ----------
  const offensive = ev.filter((e) => e.phase === "offensive");
  const boxEntryEvents = offensive.filter((e) => e.event_type === "box_entry");
  const attackEntries = [
    ...boxEntryEvents.map((e) => ({ channel: e.channel, outcome: e.outcome })),
    ...seq
      .filter((s) => s.outcome === "box_entry" || s.outcome === "final_third_entry")
      .map((s) => ({ channel: s.channel, outcome: s.outcome })),
  ];

  const defensive = ev.filter((e) => e.phase === "defensive");
  const press = defensive.filter((e) => e.event_type === "high_press");
  const pressRegains = press.filter(
    (e) => e.outcome === "regain" || e.outcome === "forced_turnover",
  ).length;
  const midBlock = defensive.filter((e) => e.event_type === "mid_block");
  const lowBlock = defensive.filter((e) => e.event_type === "low_block");
  const directBalls = defensive.filter((e) => e.event_type === "direct_ball");
  const secondBalls = defensive.filter((e) => e.event_type === "second_ball");

  const against = defensive.filter(
    (e) =>
      (e.outcome && OPPONENT_ENTRY_OUTCOMES.includes(e.outcome)) ||
      e.outcome === "chance" ||
      e.outcome === "shot" ||
      e.outcome === "goal",
  );

  const opponentChances = defensive.filter((e) => e.outcome === "chance").length;
  const opponentShots = defensive.filter((e) => e.outcome === "shot").length;
  const opponentGoals = defensive.filter((e) => e.outcome === "goal").length;
  const opponentEntries = defensive.filter(
    (e) => e.outcome && OPPONENT_ENTRY_OUTCOMES.includes(e.outcome),
  ).length;

  const channelsFor = channelTable(attackEntries);
  const channelsAgainst = channelTable(
    against.map((e) => ({ channel: e.channel, outcome: e.outcome })),
  );
  const dominantFor = channelsFor.reduce<ChannelRow | null>(
    (best, r) => (best === null || r.entries > best.entries ? r : best),
    null,
  );
  const problemAgainst = channelsAgainst.reduce<ChannelRow | null>(
    (best, r) => (best === null || r.entries > best.entries ? r : best),
    null,
  );

  const pressSuccess = pct(pressRegains, press.length);
  const progression = pct(successful, buildUps);

  const positives: string[] = [];
  const problems: string[] = [];
  if (progression !== null && progression >= 50) {
    positives.push(`Build-up progression at ${progression}% (${successful}/${buildUps})`);
  }
  if (pressSuccess !== null && pressSuccess >= 40) {
    positives.push(`High press regained the ball ${pressSuccess}% of the time`);
  }
  if (seqGoals + seqShots > 0) {
    positives.push(`${seqShots} shot${seqShots === 1 ? "" : "s"} created from build-up`);
  }
  if (progression !== null && progression < 40 && buildUps > 0) {
    problems.push(`Only ${progression}% of build-ups progressed`);
  }
  if (losses > 0) {
    const bp = top(breakdownCounts);
    problems.push(
      `${losses} build-up loss${losses === 1 ? "" : "es"}${bp ? ` — most often at ${bp}` : ""}`,
    );
  }
  if (problemAgainst && problemAgainst.entries > 0) {
    problems.push(
      `Opponent progressed mostly through the ${problemAgainst.channel.replace(/_/g, " ")} channel (${problemAgainst.entries})`,
    );
  }
  if (opponentShots > 0)
    problems.push(`${opponentShots} opponent shot${opponentShots === 1 ? "" : "s"} conceded`);

  return {
    attack: {
      buildUps,
      successfulBuildUps: successful,
      progressionPct: progression,
      finalThirdEntries: finalThird,
      boxEntries: boxEntriesSeq + boxEntryEvents.length,
      chances: seqChances + boxEntryEvents.filter((e) => e.outcome === "chance").length,
      shots: seqShots + boxEntryEvents.filter((e) => e.outcome === "shot").length,
      goals: seqGoals + boxEntryEvents.filter((e) => e.outcome === "goal").length,
      losses,
      mainBreakdown: top(breakdownCounts),
      bestRoute: top(successRouteCounts),
      mostFrequentRoute: top(routeCounts),
      mostFrequentBreakdownPoint: top(breakdownCounts),
      mostCommonCombination: top(comboCounts),
    },
    defence: {
      highPress: press.length,
      pressRegains,
      forcedLongBalls: press.filter((e) => e.outcome === "forced_long_ball").length,
      pressSuccessPct: pressSuccess,
      midBlock: midBlock.length,
      lowBlock: lowBlock.length,
      directBalls: directBalls.length,
      secondBallsWon: secondBalls.filter((e) => e.outcome === "second_ball_won").length,
      secondBallsLost: secondBalls.filter((e) => e.outcome === "second_ball_lost").length,
      opponentEntries,
      opponentChances,
      opponentShots,
      opponentGoals,
      mainProblem: problemAgainst && problemAgainst.entries > 0 ? problemAgainst.channel : null,
    },
    channelsFor,
    channelsAgainst,
    dominantChannelFor: dominantFor && dominantFor.entries > 0 ? dominantFor.channel : null,
    problemChannelAgainst:
      problemAgainst && problemAgainst.entries > 0 ? problemAgainst.channel : null,
    positives,
    problems,
    totalEvents: ev.length,
    totalSequences: seq.length,
  };
}
