import { isProgressiveCarry, isProgressivePass } from "@/lib/player-analysis/core/metrics";
// Build-up & Progression engine — pure and deterministic.
// Input: oriented events (our team attacks +x, 0–100 both axes, y < 50 = left
// as used by the defensive report) and canonical possession-loss points from
// the Defending path. Only our own team is analysed; nothing is inferred.
export interface BUEvent {
  id: string;
  match_id: string;
  period: string | null;
  minute: number | null;
  second: number | null;
  event_type: string | null;
  outcome: string | null;
  side: string | null;
  player_id: string | null;
  x_start: number | null;
  y_start: number | null;
  x_end?: number | null;
  y_end?: number | null;
}
export interface LossPoint { id: string; matchId: string; x: number; y: number; playerId: string | null }

export const PASS_TYPES = new Set(["pass", "long_ball", "through_ball", "cross", "progressive_pass", "pass_key"]);
export const CARRY_TYPES = new Set(["dribble", "progressive_carry", "carry"]);
/** Forward gain (in % of pitch length, 10 ≈ 10.5 m) that makes a pass/carry progressive when not tagged as such. */
export const PROGRESSIVE_GAIN = 25;
export const FINAL_THIRD_X = 100 * (2 / 3);
export const MIDDLE_THIRD_X = 100 / 3;
const LONG_GOAL_KICK_X = 35;

const isOwn = (e: BUEvent) => (e.side ?? "own") === "own";
const ok = (e: BUEvent) => e.outcome == null || e.outcome === "successful" || e.outcome === "success";
const has = (v: number | null | undefined): v is number => typeof v === "number" && Number.isFinite(v);
export type Channel = "left" | "centre" | "right";
export const channelOf = (y: number): Channel => (y < 33.34 ? "left" : y > 66.66 ? "right" : "centre");
export const thirdOf = (x: number) => (x < MIDDLE_THIRD_X ? "defensive" : x < FINAL_THIRD_X ? "middle" : "final") as "defensive" | "middle" | "final";

export function isProgressive(e: BUEvent): boolean {
  if (e.event_type === "progressive_pass" || e.event_type === "progressive_carry") return true;
  if (!has(e.x_start) || !has(e.x_end)) return false;
  if (e.event_type && CARRY_TYPES.has(e.event_type)) return isProgressiveCarry(e.x_start, e.y_start, e.x_end, e.y_end);
  return isProgressivePass(e.x_start, e.y_start, e.x_end, e.y_end);
}

export interface Line { id: string; x1: number; y1: number; x2: number; y2: number; ok: boolean; playerId: string | null }
interface PlayerAgg { playerId: string; passes: number; passOk: number; progressivePasses: number; progressiveCarries: number; finalThirdEntries: number; lossesOwnHalf: number }

export function buildBuildupBreakdown(events: BUEvent[], matchCount: number, losses: LossPoint[]) {
  const own = events.filter(isOwn);
  const passes = own.filter((e) => PASS_TYPES.has(e.event_type ?? ""));
  const carries = own.filter((e) => CARRY_TYPES.has(e.event_type ?? ""));
  const players = new Map<string, PlayerAgg>();
  const P = (id: string | null) => {
    if (!id) return null;
    let p = players.get(id);
    if (!p) players.set(id, (p = { playerId: id, passes: 0, passOk: 0, progressivePasses: 0, progressiveCarries: 0, finalThirdEntries: 0, lossesOwnHalf: 0 }));
    return p;
  };

  const thirds = { defensive: { att: 0, ok: 0 }, middle: { att: 0, ok: 0 }, final: { att: 0, ok: 0 } };
  const progPasses: Line[] = [];
  const progCarries: Line[] = [];
  const entries: Record<Channel, number> = { left: 0, centre: 0, right: 0 };
  const entryLines: Line[] = [];
  let longBalls = 0, longOk = 0;
  for (const e of passes) {
    const p = P(e.player_id);
    const s = ok(e);
    if (p) { p.passes++; if (s) p.passOk++; }
    if (has(e.x_start)) { const t = thirds[thirdOf(e.x_start)]; t.att++; if (s) t.ok++; }
    if (e.event_type === "long_ball") { longBalls++; if (s) longOk++; }
    if (!has(e.x_start) || !has(e.y_start) || !has(e.x_end) || !has(e.y_end)) continue;
    const line = { id: e.id, x1: e.x_start, y1: e.y_start, x2: e.x_end, y2: e.y_end, ok: s, playerId: e.player_id };
    if (s && isProgressive(e)) { progPasses.push(line); if (p) p.progressivePasses++; }
    if (s && e.x_start < FINAL_THIRD_X && e.x_end >= FINAL_THIRD_X) {
      entries[channelOf(e.y_end)]++; entryLines.push(line); if (p) p.finalThirdEntries++;
    }
  }
  for (const e of carries) {
    if (!ok(e) || !has(e.x_start) || !has(e.y_start) || !has(e.x_end) || !has(e.y_end)) continue;
    const p = P(e.player_id);
    const line = { id: e.id, x1: e.x_start, y1: e.y_start, x2: e.x_end, y2: e.y_end, ok: true, playerId: e.player_id };
    if (isProgressive(e)) { progCarries.push(line); if (p) p.progressiveCarries++; }
    if (e.x_start < FINAL_THIRD_X && e.x_end >= FINAL_THIRD_X) { entries[channelOf(e.y_end)]++; entryLines.push(line); if (p) p.finalThirdEntries++; }
  }

  // Goal kicks: short (ends inside our first 35%) vs long, with tagged outcome.
  const gk = own.filter((e) => e.event_type === "goal_kick");
  const gkShort = gk.filter((e) => has(e.x_end) && e.x_end <= LONG_GOAL_KICK_X);
  const gkLong = gk.filter((e) => has(e.x_end) && e.x_end > LONG_GOAL_KICK_X);
  const goalKicks = {
    total: gk.length,
    short: gkShort.length, shortOk: gkShort.filter(ok).length,
    long: gkLong.length, longOk: gkLong.filter(ok).length,
    unlocated: gk.length - gkShort.length - gkLong.length,
    points: gk.filter((e) => has(e.x_end) && has(e.y_end)).map((e) => ({ id: e.id, x: e.x_end as number, y: e.y_end as number, ok: ok(e), long: (e.x_end as number) > LONG_GOAL_KICK_X })),
  };

  // Possession losses in build-up: canonical Defending-path points in our two first thirds.
  const buLosses = losses.filter((l) => l.x < FINAL_THIRD_X);
  const lossByThird = { defensive: buLosses.filter((l) => l.x < MIDDLE_THIRD_X).length, middle: buLosses.filter((l) => l.x >= MIDDLE_THIRD_X).length };
  const lossByChannel: Record<Channel, number> = { left: 0, centre: 0, right: 0 };
  for (const l of buLosses) { lossByChannel[channelOf(l.y)]++; const p = P(l.playerId); if (p && l.x < 50) p.lossesOwnHalf++; }

  const located = passes.filter((e) => has(e.x_start)).length;
  const passOk = passes.filter(ok).length;
  const perMatch = (n: number) => Math.round((n / Math.max(1, matchCount)) * 10) / 10;
  return {
    matchCount,
    kpis: {
      passes: passes.length,
      passAccuracy: passes.length ? Math.round((passOk / passes.length) * 100) : null,
      progressivePasses: progPasses.length,
      progressiveCarries: progCarries.length,
      finalThirdEntries: entryLines.length,
      finalThirdEntriesPerMatch: perMatch(entryLines.length),
      longBalls, longBallAccuracy: longBalls ? Math.round((longOk / longBalls) * 100) : null,
      buildupLosses: buLosses.length,
      buildupLossesPerMatch: perMatch(buLosses.length),
      locatedPasses: located,
    },
    thirds: (["defensive", "middle", "final"] as const).map((t) => ({ third: t, attempts: thirds[t].att, completed: thirds[t].ok, accuracy: thirds[t].att ? Math.round((thirds[t].ok / thirds[t].att) * 100) : null })),
    goalKicks,
    entries,
    entryLines,
    progPasses,
    progCarries,
    losses: buLosses,
    lossByThird,
    lossByChannel,
    players: [...players.values()]
      .filter((p) => p.passes + p.progressiveCarries + p.lossesOwnHalf > 0)
      .sort((a, b) => b.progressivePasses + b.progressiveCarries + b.finalThirdEntries - (a.progressivePasses + a.progressiveCarries + a.finalThirdEntries)),
  };
}
export type BuildupBreakdown = ReturnType<typeof buildBuildupBreakdown>;
