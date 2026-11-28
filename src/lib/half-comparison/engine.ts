// Half vs Half comparison — one match, first half against second half.
//
// Every number reuses a canonical engine: defensive volume, thirds, recoveries,
// pressing territory and conceded goals come from analyseTeamDefending; our
// shots and xG from shotsWithXG; shot outcomes from outcome-classification.
// This module only splits the already-oriented events by period and by
// 15-minute window, so the comparison cannot disagree with Team Defending.

import { analyseTeamDefending, thirdOfX, type DefendEvent } from "@/lib/team-defending/analysis";
import { shotsWithXG, dedupeShotEvents, type XgEvent } from "@/lib/analytics/xg/aggregate";
import {
  isGoalEvent,
  isShotAttempt,
  isShotOnTarget,
  isSuccessOutcome,
  isFailureOutcome,
} from "@/lib/matches/outcome-classification";

export type HalfKey = "first_half" | "second_half";
export const HALVES: readonly HalfKey[] = ["first_half", "second_half"];
export const HALF_LABEL: Record<HalfKey, string> = {
  first_half: "1st half",
  second_half: "2nd half",
};

/** Oriented event (we attack right, our goal at x = 0). */
export interface HalfEvent {
  id: string;
  event_type: string;
  outcome: string;
  side?: string | null;
  period?: string | null;
  minute: number;
  second: number;
  player_id: string | null;
  x_start?: number | null;
  y_start?: number | null;
  x_end?: number | null;
  y_end?: number | null;
  tags?: string[] | null;
  metadata?: unknown;
}

export interface HalfPoint { id: string; x: number; y: number }

export interface HalfSummary {
  half: HalfKey;
  events: number;
  defensiveActions: number;
  /** Located defensive actions per third (our goal at x = 0). */
  actionsByThird: { defensive: number; middle: number; attacking: number };
  /** Share of located defensive actions in our own third, 0-100. */
  deepActionShare: number | null;
  recoveries: number;
  recoveriesByThird: { defensive: number; middle: number; attacking: number };
  /** Mean x of located recoveries, in metres from our goal (105 m pitch). */
  avgRecoveryHeightM: number | null;
  oppHalfRegains: number;
  oppHalfRegainShare: number | null;
  clearances: number;
  losses: number;
  lossesInOwnThird: number;
  passes: number;
  passesCompleted: number;
  passAccuracy: number | null;
  shots: number;
  shotsOnTarget: number;
  goals: number;
  xg: number;
  concededShots: number;
  concededShotsOnTarget: number;
  concededGoals: number;
  /** Our tagged concessions that hand the opponent a set piece. */
  cornersConceded: number;
  freeKicksConceded: number;
  /** Events tagged at minute 0 after the first 2 minutes of play are impossible to place in a window. */
  untimedEvents: number;
  recoveryPoints: HalfPoint[];
  defensivePoints: HalfPoint[];
  concededShotPoints: HalfPoint[];
}

export interface WindowRow {
  /** Start minute of the 15-minute window, in match minutes. */
  from: number;
  label: string;
  half: HalfKey;
  defensiveActions: number;
  deepActionShare: number | null;
  recoveries: number;
  concededShots: number;
  concededGoals: number;
}

export interface HalfComparison {
  halves: Record<HalfKey, HalfSummary>;
  /** False when too many events carry no real match minute for 15-minute windows. */
  timingReliable: boolean;
  windows: WindowRow[];
  /** Plain statements built only from the numbers above. */
  findings: string[];
}

const PITCH_M = 105;
const r1 = (v: number) => Math.round(v * 10) / 10;
const r2 = (v: number) => Math.round(v * 100) / 100;
const pct = (a: number, b: number): number | null => (b > 0 ? r1((a * 100) / b) : null);

function toDefend(e: HalfEvent): DefendEvent {
  return {
    id: e.id, match_id: "m", event_type: e.event_type, outcome: e.outcome,
    side: e.side ?? "own", player_id: e.player_id, minute: e.minute, second: e.second,
    x_start: e.x_start ?? null, y_start: e.y_start ?? null, x_end: e.x_end ?? null,
    y_end: e.y_end ?? null, metadata: e.metadata,
  };
}

const toXg = (e: HalfEvent): XgEvent => ({
  id: e.id, match_id: "m", event_type: e.event_type, outcome: e.outcome,
  x_start: e.x_start ?? null, y_start: e.y_start ?? null, x_end: e.x_end ?? null,
  y_end: e.y_end ?? null, tags: e.tags ?? null, side: e.side ?? null,
  player_id: e.player_id, minute: e.minute, second: e.second,
});

const isOpp = (e: { side?: string | null }) => e.side === "opponent";

function concededShotRows(events: readonly HalfEvent[]) {
  return dedupeShotEvents(events.filter(isOpp).map(toXg)).filter((s) => isShotAttempt(s as never));
}

function summarise(half: HalfKey, events: readonly HalfEvent[]): HalfSummary {
  const d = analyseTeamDefending(events.map(toDefend), 1);
  const byThird = (k: "actions" | "recoveries" | "losses") => {
    const get = (t: string) => d.thirds.find((r) => r.third === t)?.[k] ?? 0;
    return { defensive: get("defensive"), middle: get("middle"), attacking: get("attacking") };
  };
  const actionsByThird = byThird("actions");
  const located = actionsByThird.defensive + actionsByThird.middle + actionsByThird.attacking;
  const recPts = d.recovery.points;
  const own = events.filter((e) => !isOpp(e));
  const passes = own.filter((e) => e.event_type === "pass");
  const decided = passes.filter((e) => isSuccessOutcome(e as never) || isFailureOutcome(e as never));
  const completed = passes.filter((e) => isSuccessOutcome(e as never)).length;
  const ourShots = shotsWithXG(own.map(toXg)).filter((s) => isShotAttempt(s.event as never));
  const conceded = concededShotRows(events);
  const defPts: HalfPoint[] = d.families.flatMap((f) => f.points.map((p) => ({ id: p.id, x: p.x, y: p.y })));
  return {
    half,
    events: events.length,
    defensiveActions: d.volume.defensiveActions,
    actionsByThird,
    deepActionShare: pct(actionsByThird.defensive, located),
    recoveries: d.recovery.recoveries,
    recoveriesByThird: byThird("recoveries"),
    avgRecoveryHeightM: recPts.length
      ? r1((recPts.reduce((s, p) => s + p.x, 0) / recPts.length) * (PITCH_M / 100))
      : null,
    oppHalfRegains: d.pressing.oppHalfRegains,
    oppHalfRegainShare: d.pressing.oppHalfRegainShare,
    clearances: d.volume.clearances,
    losses: d.losses.total,
    lossesInOwnThird: d.losses.byThird.find((r) => r.third === "defensive")?.losses ?? 0,
    passes: passes.length,
    passesCompleted: completed,
    passAccuracy: pct(completed, decided.length),
    shots: ourShots.length,
    shotsOnTarget: ourShots.filter((s) => isShotOnTarget(s.event as never)).length,
    goals: ourShots.filter((s) => isGoalEvent(s.event as never)).length,
    xg: r2(ourShots.reduce((s, x) => s + (x.xg.xg ?? 0), 0)),
    concededShots: conceded.length,
    concededShotsOnTarget: conceded.filter((s) => isShotOnTarget(s as never)).length,
    concededGoals: d.concession.goals,
    cornersConceded: own.filter((e) => e.event_type === "corner_conceded").length,
    freeKicksConceded: own.filter((e) => e.event_type === "free_kick_conceded").length,
    untimedEvents: half === "first_half" ? events.filter((e) => e.minute === 0 && e.second === 0).length : events.filter((e) => e.minute <= 45 && e.second === 0).length,
    recoveryPoints: recPts.map((p) => ({ id: p.id, x: p.x, y: p.y })),
    defensivePoints: defPts,
    concededShotPoints: conceded
      .filter((s) => s.x_start != null && s.y_start != null)
      .map((s) => ({ id: s.id, x: s.x_start as number, y: s.y_start as number })),
  };
}

function windowsOf(byHalf: Record<HalfKey, HalfEvent[]>): WindowRow[] {
  const rows: WindowRow[] = [];
  for (const half of HALVES) {
    const evs = byHalf[half];
    const base = half === "first_half" ? 0 : 45;
    for (let i = 0; i < 3; i++) {
      const from = base + i * 15;
      const last = i === 2;
      const slice = evs.filter((e) => {
        const m = e.minute;
        return m >= from && (last ? true : m < from + 15);
      });
      if (!slice.length) continue;
      const d = analyseTeamDefending(slice.map(toDefend), 1);
      const def = d.thirds.find((t) => t.third === "defensive")?.actions ?? 0;
      const loc = d.thirds.reduce((s, t) => s + t.actions, 0);
      rows.push({
        from, half,
        label: last ? `${from}'–${from + 15}'+` : `${from}'–${from + 15}'`,
        defensiveActions: d.volume.defensiveActions,
        deepActionShare: pct(def, loc),
        recoveries: d.recovery.recoveries,
        concededShots: concededShotRows(slice).length,
        concededGoals: d.concession.goals,
      });
    }
  }
  return rows;
}

function findingsOf(a: HalfSummary, b: HalfSummary): string[] {
  const out: string[] = [];
  if (a.deepActionShare != null && b.deepActionShare != null && Math.abs(b.deepActionShare - a.deepActionShare) >= 10) {
    out.push(
      b.deepActionShare > a.deepActionShare
        ? `The block dropped: ${b.deepActionShare}% of located defensive actions were in our own third after the break, against ${a.deepActionShare}% before it.`
        : `The block moved up: our-third share of defensive actions fell from ${a.deepActionShare}% to ${b.deepActionShare}%.`,
    );
  }
  if (a.avgRecoveryHeightM != null && b.avgRecoveryHeightM != null && Math.abs(b.avgRecoveryHeightM - a.avgRecoveryHeightM) >= 5) {
    out.push(`Average regain height moved from ${a.avgRecoveryHeightM} m to ${b.avgRecoveryHeightM} m from our goal.`);
  }
  if (a.oppHalfRegains !== b.oppHalfRegains) {
    out.push(`Regains in the opponent half: ${a.oppHalfRegains} in the 1st half, ${b.oppHalfRegains} in the 2nd.`);
  }
  if (a.passes > 0 && Math.abs(b.passes - a.passes) / a.passes >= 0.2) {
    out.push(`Passes went from ${a.passes} to ${b.passes} (${b.passes > a.passes ? "+" : ""}${Math.round(((b.passes - a.passes) * 100) / a.passes)}%).`);
  }
  if (b.clearances !== a.clearances) out.push(`Clearances: ${a.clearances} → ${b.clearances}.`);
  if (b.cornersConceded !== a.cornersConceded) out.push(`Corners conceded: ${a.cornersConceded} → ${b.cornersConceded}.`);
  if (b.concededShots !== a.concededShots || b.concededGoals !== a.concededGoals) {
    out.push(
      a.concededShots + b.concededShots > 0
        ? `Chances against us: ${a.concededShots} shots / ${a.concededGoals} goals in the 1st half, ${b.concededShots} shots / ${b.concededGoals} goals in the 2nd.`
        : `Goals conceded: ${a.concededGoals} in the 1st half, ${b.concededGoals} in the 2nd.`,
    );
  }
  return out;
}

export function compareHalves(events: readonly HalfEvent[]): HalfComparison {
  const byHalf: Record<HalfKey, HalfEvent[]> = { first_half: [], second_half: [] };
  for (const e of events) {
    if (e.period === "first_half" || e.period === "second_half") byHalf[e.period].push(e);
  }
  const halves = {
    first_half: summarise("first_half", byHalf.first_half),
    second_half: summarise("second_half", byHalf.second_half),
  };
  const untimed = halves.first_half.untimedEvents + halves.second_half.untimedEvents;
  const total = halves.first_half.events + halves.second_half.events;
  const timingReliable = total === 0 || untimed / total <= 0.1;
  return { halves, timingReliable, windows: timingReliable ? windowsOf(byHalf) : [], findings: findingsOf(halves.first_half, halves.second_half) };
}

export { thirdOfX };
