// Counter-attacks & Transitions engine — pure and deterministic.
//
// Consumes only canonical layers, never redefines them:
//   * attacking transitions (regain-started possessions), funnel, sources,
//     first actions, per-match trends           → analyseTeamTransitions
//   * possessions lost, outcome after the loss, loss players
//                                                → analyseDefensivePossessionLoss
//                                                  (the Defending page path)
//   * tempo ("fast attack")                      → sequence.fast_attack; null is
//                                                  reported as "timing not reliable",
//                                                  never guessed.
// Points arrive in the engine frame (x = width, y = length toward our attack)
// and are converted once here to the report frame (x = length, y = width).
import type { TeamTransitionAnalysis, AttackingTransitionRow, CountRow } from "@/lib/team-transitions";
import { THIRD_LABEL } from "@/lib/team-transitions";
import type { DefensiveLossAnalysis } from "@/lib/team-defending/possession-loss";
import type { PitchThird } from "@/lib/pitch-orientation";

export interface SeqMeta { period: string; minute: number | null; second: number | null; fast: boolean | null }
export type RegainTone = "goal" | "shot" | "final_third" | "none";
export type LossTone = "goal_conceded" | "ball_recovered" | "defensive_action_only" | "not_tagged";

const clock = (m: number | null | undefined, s: number | null | undefined) =>
  m == null ? "—" : `${String(m).padStart(2, "0")}:${String(s ?? 0).padStart(2, "0")}`;
const pct = (a: number, b: number) => (b > 0 ? Math.round((a * 1000) / b) / 10 : null);
const human = (v: string) => v.replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase());
const toReport = (p: { x: number; y: number } | null) =>
  p && Number.isFinite(p.x) && Number.isFinite(p.y) ? { x: p.y, y: p.x } : null;

export function regainTone(r: AttackingTransitionRow): RegainTone {
  if (r.goals > 0) return "goal";
  if (r.shots > 0) return "shot";
  if (r.reachedFinalThird === true) return "final_third";
  return "none";
}

export function buildTransitionBreakdown(
  t: TeamTransitionAnalysis,
  loss: DefensiveLossAnalysis,
  meta: ReadonlyMap<string, SeqMeta>,
) {
  const rows = t.attacking.rows;
  const f = t.attacking.funnel;
  const fastKnown = rows.filter((r) => meta.get(r.sequenceId)?.fast != null);
  const fast = rows.filter((r) => meta.get(r.sequenceId)?.fast === true);

  const thirdConversion = (["defensive", "middle", "attacking"] as PitchThird[]).map((th) => {
    const list = rows.filter((r) => r.regainThird === th);
    return {
      third: th, label: THIRD_LABEL[th], regains: list.length,
      reachedFinalThird: list.filter((r) => r.reachedFinalThird === true).length,
      withShot: list.filter((r) => r.shots > 0).length,
      goals: list.reduce((s, r) => s + r.goals, 0),
      toShot: pct(list.filter((r) => r.shots > 0).length, list.length),
    };
  });

  const regainPoints = rows
    .map((r) => ({ id: r.sequenceId, p: toReport(r.start), tone: regainTone(r) }))
    .filter((r): r is { id: string; p: { x: number; y: number }; tone: RegainTone } => !!r.p)
    .map((r) => ({ id: r.id, x: r.p.x, y: r.p.y, tone: r.tone }));

  const dangerous = rows
    .filter((r) => r.shots > 0)
    .map((r) => {
      const m = meta.get(r.sequenceId);
      const s = toReport(r.start);
      const e = toReport(r.end);
      return {
        sequenceId: r.sequenceId, matchId: r.matchId, period: m?.period ?? "", minute: m?.minute ?? null,
        clock: clock(m?.minute, m?.second), source: human(r.regainSource),
        third: r.regainThird ? THIRD_LABEL[r.regainThird] : "Not located",
        firstAction: r.firstAction ? human(r.firstAction) : "Not tagged", firstPlayerId: r.firstActionPlayerId,
        passes: r.passes, shots: r.shots, onTarget: r.shotsOnTarget, goals: r.goals,
        fast: m?.fast ?? null, start: s, end: e,
      };
    })
    .sort((a, b) => (a.matchId ?? "").localeCompare(b.matchId ?? "") || a.period.localeCompare(b.period) || (a.minute ?? 0) - (b.minute ?? 0));

  const lossPoints = loss.points
    .map((p) => ({ id: p.sequenceId, ...toReport(p)!, tone: p.outcome as LossTone, playerId: p.playerId }));

  const concededAfterLoss = t.defensive.rows
    .filter((r) => r.concededLinked)
    .map((r) => ({
      sequenceId: r.sequenceId, matchId: r.matchId,
      clock: clock(r.provenance?.minute, r.provenance?.second),
      reason: r.lossReason === "unsuccessful_action" ? `${human(r.lossAction ?? "Action")} unsuccessful` : human(r.lossReason),
      third: r.lossThird ? THIRD_LABEL[r.lossThird] : "Not located",
      playerId: r.lossPlayerId, point: toReport(r.loss),
    }));

  const recovered = loss.byOutcome.find((o) => o.key === "ball_recovered")?.count ?? 0;
  const lossByThird: CountRow[] = t.defensive.byLossThird;

  return {
    kpis: {
      regains: f.transitions,
      regainsPerMatch: t.matches > 0 ? Math.round((f.transitions / t.matches) * 10) / 10 : null,
      reachedFinalThird: f.reachedFinalThird, toFinalThird: f.toFinalThird,
      withShot: f.withShot, toShot: f.toShot, withGoal: f.withGoal,
      fastAttacks: fast.length, fastKnown: fastKnown.length,
      possessionsLost: loss.total, recovered, recoveryRate: pct(recovered, loss.total),
      defensiveThirdLosses: loss.defensiveThird, concededAfterLoss: concededAfterLoss.length,
    },
    attacking: {
      funnel: f,
      bySource: t.attacking.bySource.filter((r) => r.count > 0),
      byRegainThird: t.attacking.byRegainThird,
      byChannel: t.attacking.byRegainChannel,
      byFirstAction: t.attacking.byFirstAction.slice(0, 6),
      thirdConversion,
      regainPoints,
      dangerous,
      players: t.attacking.players.slice(0, 12),
    },
    defensive: {
      byOutcome: loss.byOutcome,
      byReason: loss.byReason.slice(0, 6),
      byThird: lossByThird,
      lossPoints,
      concededAfterLoss,
      players: loss.players.slice(0, 12),
      withoutLocation: loss.withoutLocation,
    },
    trends: t.trends,
    coverage: { ...t.coverage, lossesWithoutLocation: loss.withoutLocation, fastUnknown: rows.length - fastKnown.length },
  };
}
export type TransitionBreakdown = ReturnType<typeof buildTransitionBreakdown>;
