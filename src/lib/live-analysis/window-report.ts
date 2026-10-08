// Coach report for any time window (last 10', 10-minute blocks, half, match).
// Derived only from tagged Live Analysis events and build-ups — nothing is
// estimated. Pitch convention: x 0→100 = our goal → opponent goal.

import {
  CHANNELS,
  CHANNEL_LABELS,
  EVENT_TYPE_LABELS,
  OUTCOME_LABELS,
  channelFromY,
  type LiveChannel,
  type LiveEventRow,
  type LiveOutcome,
  type LivePeriod,
  type LiveSequenceRow,
} from "./taxonomy";
import { isDangerAgainstUs } from "./map-data";

export type WindowId =
  | "last10"
  | "h1_0"
  | "h1_10"
  | "h1_20"
  | "h1_30"
  | "h2_45"
  | "h2_55"
  | "h2_65"
  | "h2_75"
  | "first_half"
  | "second_half"
  | "full_match";

export type ReportWindow = { id: WindowId; label: string; period?: LivePeriod; from?: number; to?: number };

export const WINDOWS: ReportWindow[] = [
  { id: "last10", label: "Last 10'" },
  { id: "h1_0", label: "0–10'", period: "first_half", from: 0, to: 10 },
  { id: "h1_10", label: "10–20'", period: "first_half", from: 10, to: 20 },
  { id: "h1_20", label: "20–30'", period: "first_half", from: 20, to: 30 },
  { id: "h1_30", label: "30–45+'", period: "first_half", from: 30, to: Infinity },
  { id: "first_half", label: "1st Half", period: "first_half" },
  { id: "h2_45", label: "45–55'", period: "second_half", from: 45, to: 55 },
  { id: "h2_55", label: "55–65'", period: "second_half", from: 55, to: 65 },
  { id: "h2_65", label: "65–75'", period: "second_half", from: 65, to: 75 },
  { id: "h2_75", label: "75–90+'", period: "second_half", from: 75, to: Infinity },
  { id: "second_half", label: "2nd Half", period: "second_half" },
  { id: "full_match", label: "Full Match" },
];

export type Third = "own" | "middle" | "final";
export const THIRD_LABELS: Record<Third, string> = {
  own: "Our defensive third",
  middle: "Middle third",
  final: "Attacking third",
};
export function thirdOf(x: number): Third {
  return x < 100 / 3 ? "own" : x < 200 / 3 ? "middle" : "final";
}

export type ReportPoint = {
  key: string;
  x: number;
  y: number;
  minute: number;
  second: number;
  channel: LiveChannel;
  third: Third;
  label: string;
  playerId: string | null;
  outcome: LiveOutcome | null;
};

const LOSS: LiveOutcome[] = [
  "lost_possession",
  "opponent_interception",
  "press_broke_build_up",
  "second_ball_lost",
];
const REGAIN: LiveOutcome[] = ["regain", "forced_turnover", "second_ball_won"];
const ATTACK: LiveOutcome[] = ["final_third_entry", "box_entry", "chance", "shot", "goal"];

type Timed = { period: LivePeriod; minute: number };

function inWindow(t: Timed, w: ReportWindow, last10From: number, lastPeriod: LivePeriod | null) {
  if (w.id === "last10") return t.period === lastPeriod && t.minute >= last10From;
  if (w.period && t.period !== w.period) return false;
  if (w.from !== undefined && (t.minute < w.from || t.minute >= (w.to ?? Infinity))) return false;
  return true;
}

function lastStep(s: LiveSequenceRow) {
  const st = s.steps[s.steps.length - 1];
  if (!st) return null;
  return { x: st.x_end ?? st.x, y: st.y_end ?? st.y, playerId: st.receiver_player_id ?? st.player_id };
}

function count<T extends string>(items: T[]): { key: T; n: number }[] {
  const m = new Map<T, number>();
  for (const i of items) m.set(i, (m.get(i) ?? 0) + 1);
  return [...m.entries()].map(([key, n]) => ({ key, n })).sort((a, b) => b.n - a.n);
}

export type ReportSection = {
  points: ReportPoint[];
  total: number;
  byThird: { key: Third; n: number }[];
  byChannel: { key: LiveChannel; n: number }[];
  byCause: { key: string; n: number }[];
  byPlayer: { key: string; n: number }[];
};

function section(points: ReportPoint[]): ReportSection {
  return {
    points,
    total: points.length,
    byThird: (["own", "middle", "final"] as Third[]).map((k) => ({
      key: k,
      n: points.filter((p) => p.third === k).length,
    })),
    byChannel: CHANNELS.map((c) => ({ key: c, n: points.filter((p) => p.channel === c).length })),
    byCause: count(points.map((p) => p.label)),
    byPlayer: count(points.map((p) => p.playerId).filter((x): x is string => !!x)),
  };
}

export type WindowReport = {
  window: ReportWindow;
  rangeLabel: string;
  losses: ReportSection;
  danger: ReportSection;
  regains: ReportSection;
  attack: ReportSection;
  shotsFor: number;
  goalsFor: number;
  shotsAgainst: number;
  goalsAgainst: number;
  takeaways: { tone: "bad" | "good" | "info"; text: string }[];
  timeline: { label: string; losses: number; danger: number; regains: number; attack: number }[];
  totalTagged: number;
};

export function buildWindowReport(
  events: LiveEventRow[],
  sequences: LiveSequenceRow[],
  windowId: WindowId,
  playerName: (id: string | null) => string,
): WindowReport {
  const w = WINDOWS.find((x) => x.id === windowId) ?? WINDOWS[WINDOWS.length - 1]!;
  const all: Timed[] = [...events, ...sequences];
  const latest = all.reduce<Timed | null>(
    (b, t) =>
      !b || (t.period === "second_half" && b.period !== "second_half") || (t.period === b.period && t.minute > b.minute)
        ? t
        : b,
    null,
  );
  const lastPeriod = latest?.period ?? null;
  const last10From = latest ? Math.max(latest.period === "second_half" ? 45 : 0, latest.minute - 9) : 0;
  const rangeLabel =
    w.id === "last10"
      ? latest
        ? `${last10From}'–${latest.minute + 1}'`
        : "no tags yet"
      : w.label;

  const ev = events.filter((e) => inWindow(e, w, last10From, lastPeriod));
  const sq = sequences.filter((s) => inWindow(s, w, last10From, lastPeriod));

  const pt = (
    key: string,
    x: number,
    y: number,
    t: { minute: number; second: number },
    label: string,
    playerId: string | null,
    outcome: LiveOutcome | null,
    channel?: LiveChannel | null,
  ): ReportPoint => ({
    key,
    x,
    y,
    minute: t.minute,
    second: t.second,
    channel: channel ?? channelFromY(y),
    third: thirdOf(x),
    label,
    playerId,
    outcome,
  });

  const lossPts: ReportPoint[] = [];
  const dangerPts: ReportPoint[] = [];
  const regainPts: ReportPoint[] = [];
  const attackPts: ReportPoint[] = [];

  for (const e of ev) {
    const o = e.outcome;
    if (!o) continue;
    if (LOSS.includes(o)) {
      lossPts.push(pt(e.id, e.x, e.y, e, `${EVENT_TYPE_LABELS[e.event_type]} · ${OUTCOME_LABELS[o]}`, e.player_id, o, e.channel));
    }
    if (e.phase === "defensive" && isDangerAgainstUs(o)) {
      dangerPts.push(pt(e.id, e.x, e.y, e, OUTCOME_LABELS[o], e.player_id, o, e.channel));
    }
    if (REGAIN.includes(o)) {
      regainPts.push(pt(e.id, e.x, e.y, e, `${EVENT_TYPE_LABELS[e.event_type]} · ${OUTCOME_LABELS[o]}`, e.player_id, o, e.channel));
    }
    if (e.phase === "offensive" && ATTACK.includes(o)) {
      attackPts.push(pt(e.id, e.x, e.y, e, OUTCOME_LABELS[o], e.player_id, o, e.channel));
    }
  }
  for (const s of sq) {
    const end = lastStep(s);
    if (!end || !s.outcome) continue;
    if (LOSS.includes(s.outcome)) {
      // The last passer is the player who lost it (the attempted pass).
      const last = s.steps[s.steps.length - 1]!;
      lossPts.push(
        pt(s.id, last.x, last.y, s, `${EVENT_TYPE_LABELS[s.event_type]} · ${OUTCOME_LABELS[s.outcome]}`, last.player_id, s.outcome, last.channel),
      );
    } else if (ATTACK.includes(s.outcome)) {
      attackPts.push(pt(s.id, end.x, end.y, s, OUTCOME_LABELS[s.outcome], end.playerId, s.outcome));
    }
  }

  const losses = section(lossPts);
  const danger = section(dangerPts);
  const regains = section(regainPts);
  const attack = section(attackPts);

  const shotsFor = attackPts.filter((p) => p.outcome === "shot" || p.outcome === "goal").length;
  const goalsFor = attackPts.filter((p) => p.outcome === "goal").length;
  const shotsAgainst = dangerPts.filter((p) => p.outcome === "shot" || p.outcome === "goal").length;
  const goalsAgainst = dangerPts.filter((p) => p.outcome === "goal").length;

  const takeaways: WindowReport["takeaways"] = [];
  const topThird = [...losses.byThird].sort((a, b) => b.n - a.n)[0];
  if (losses.total > 0 && topThird) {
    const cause = losses.byCause[0];
    takeaways.push({
      tone: topThird.key === "own" ? "bad" : "info",
      text: `Lost the ball ${losses.total}× — ${topThird.n} in ${THIRD_LABELS[topThird.key].toLowerCase()}${cause ? `, mostly “${cause.key}” (${cause.n})` : ""}.`,
    });
  }
  const topLoser = losses.byPlayer[0];
  if (topLoser && topLoser.n >= 2) {
    takeaways.push({ tone: "bad", text: `${playerName(topLoser.key)} lost it most (${topLoser.n}×).` });
  }
  const dCh = [...danger.byChannel].sort((a, b) => b.n - a.n)[0];
  if (danger.total > 0 && dCh && dCh.n > 0) {
    takeaways.push({
      tone: "bad",
      text: `Opponent threat ${danger.total}× — ${dCh.n} through our ${CHANNEL_LABELS[dCh.key].toLowerCase()}${shotsAgainst ? `, ${shotsAgainst} shot${shotsAgainst === 1 ? "" : "s"} against` : ""}.`,
    });
  }
  const aCh = [...attack.byChannel].sort((a, b) => b.n - a.n)[0];
  if (attack.total > 0 && aCh && aCh.n > 0) {
    takeaways.push({
      tone: "good",
      text: `Best attacking lane: ${CHANNEL_LABELS[aCh.key]} (${aCh.n} of ${attack.total} entries/chances).`,
    });
  }
  const rTh = [...regains.byThird].sort((a, b) => b.n - a.n)[0];
  if (regains.total > 0 && rTh) {
    takeaways.push({
      tone: "good",
      text: `Won the ball back ${regains.total}× — most in ${THIRD_LABELS[rTh.key].toLowerCase()} (${rTh.n}).`,
    });
  }

  // 10-minute blocks of the selected scope (or the whole match).
  const blocks = WINDOWS.filter((b) => b.from !== undefined).filter(
    (b) => !w.period || b.period === w.period,
  );
  const timeline = blocks.map((b) => {
    const f = (p: ReportPoint & { period?: LivePeriod }) => p;
    void f;
    const inB = (t: Timed) => inWindow(t, b, 0, null);
    const evB = events.filter(inB);
    const sqB = sequences.filter(inB);
    const lossN =
      evB.filter((e) => e.outcome && LOSS.includes(e.outcome)).length +
      sqB.filter((s) => s.outcome && LOSS.includes(s.outcome)).length;
    return {
      label: b.label,
      losses: lossN,
      danger: evB.filter((e) => e.phase === "defensive" && isDangerAgainstUs(e.outcome)).length,
      regains: evB.filter((e) => e.outcome && REGAIN.includes(e.outcome)).length,
      attack:
        evB.filter((e) => e.phase === "offensive" && e.outcome && ATTACK.includes(e.outcome)).length +
        sqB.filter((s) => s.outcome && ATTACK.includes(s.outcome)).length,
    };
  });

  return {
    window: w,
    rangeLabel,
    losses,
    danger,
    regains,
    attack,
    shotsFor,
    goalsFor,
    shotsAgainst,
    goalsAgainst,
    takeaways,
    timeline,
    totalTagged: ev.length + sq.length,
  };
}
