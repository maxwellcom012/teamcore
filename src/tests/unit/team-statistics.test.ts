// Team Statistics Engine — Phase 8.2.
//
// Guards the guarantees the coach relies on: only played matches count,
// canonical shot resolution, honest nulls instead of fabricated zeros,
// oriented progression, and rates that are mathematically valid.

import { describe, expect, it } from "vitest";
import {
  createTeamStatisticsEngine,
  type TeamStatisticEventRow,
  type TeamStatisticMatchRow,
  type TeamStatisticsDataset,
} from "@/lib/team-statistics";

const match = (p: Partial<TeamStatisticMatchRow>): TeamStatisticMatchRow => ({
  id: p.id ?? "m1",
  kickoff_at: p.kickoff_at ?? "2026-01-01T12:00:00Z",
  season_id: p.season_id ?? "s1",
  competition_type: p.competition_type ?? "league",
  competition_name: p.competition_name ?? "League",
  opponent_name: p.opponent_name ?? "Rivals",
  venue_type: p.venue_type ?? "home",
  duration_minutes: p.duration_minutes ?? 90,
  score_own: p.score_own ?? 1,
  score_opponent: p.score_opponent ?? 0,
  status: p.status ?? "completed",
  abandoned: p.abandoned ?? false,
  attack_direction: p.attack_direction ?? { first_half: "right", second_half: "left" },
});

let seq = 0;
const ev = (p: Partial<TeamStatisticEventRow>): TeamStatisticEventRow => ({
  id: p.id ?? `e${++seq}`,
  match_id: p.match_id ?? "m1",
  period: p.period ?? "first_half",
  minute: p.minute ?? 10,
  second: p.second ?? 0,
  player_id: p.player_id ?? "p1",
  event_type: p.event_type ?? "pass",
  outcome: p.outcome ?? "successful",
  side: p.side ?? "own",
  ...p,
});

const dataset = (d: Partial<TeamStatisticsDataset>): TeamStatisticsDataset => ({
  matches: d.matches ?? [match({})],
  participations: d.participations ?? [],
  events: d.events ?? [],
});

describe("match inclusion", () => {
  it("counts finished matches only, and never a scheduled or live one", () => {
    const engine = createTeamStatisticsEngine(
      dataset({
        matches: [
          match({ id: "done", status: "completed" }),
          match({ id: "live", status: "live" }),
          match({ id: "later", status: "scheduled", score_own: null, score_opponent: null }),
        ],
      }),
    );
    expect(engine.getTeamStatistics().matches!.raw).toBe(1);
    expect(engine.getTeamStatistics({ include_in_progress: true }).matches!.raw).toBe(2);
    expect(
      engine.getTeamStatistics({ include_in_progress: true, include_unplayed: true })
        .matches!.raw,
    ).toBe(3);
  });

  it("keeps season, venue and date filters working", () => {
    const engine = createTeamStatisticsEngine(
      dataset({
        matches: [
          match({ id: "a", venue_type: "home", kickoff_at: "2026-01-01T00:00:00Z" }),
          match({ id: "b", venue_type: "away", kickoff_at: "2026-02-01T00:00:00Z" }),
        ],
      }),
    );
    expect(engine.getTeamStatistics({ away_only: true }).matches!.raw).toBe(1);
    expect(
      engine.getTeamStatistics({ date_from: "2026-01-15" }).matches!.raw,
    ).toBe(1);
  });
});

describe("results and scoring", () => {
  it("reports wins, clean sheets and scoring matches from recorded scores", () => {
    const engine = createTeamStatisticsEngine(
      dataset({
        matches: [
          match({ id: "w", score_own: 2, score_opponent: 0 }),
          match({ id: "d", score_own: 0, score_opponent: 0 }),
          match({ id: "l", score_own: 1, score_opponent: 3 }),
        ],
      }),
    );
    const s = engine.getTeamStatistics();
    expect(s.wins!.raw).toBe(1);
    expect(s.draws!.raw).toBe(1);
    expect(s.losses!.raw).toBe(1);
    expect(s.goals_for!.raw).toBe(3);
    expect(s.goals_against!.raw).toBe(3);
    expect(s.goal_difference!.raw).toBe(0);
    expect(s.clean_sheets!.raw).toBe(2);
    expect(s.scoring_matches!.raw).toBe(2);
    expect(s.failed_to_score!.raw).toBe(1);
  });
});

describe("shots, xG and canonical resolution", () => {
  it("counts a goal tagged beside its shot once and derives xG from it", () => {
    const engine = createTeamStatisticsEngine(
      dataset({
        events: [
          ev({ id: "s1", event_type: "shot", outcome: "goal", x_start: 90, y_start: 50 }),
          ev({ id: "g1", event_type: "goal", outcome: "goal", x_start: 90, y_start: 50 }),
        ],
      }),
    );
    const s = engine.getTeamStatistics();
    expect(s.shots!.raw).toBe(1);
    expect(s.xg_for!.raw).toBeGreaterThan(0);
    expect(s.xg_per_shot!.raw).toBeCloseTo(s.xg_for!.raw as number, 3);
    expect(s.xg_per_shot!.perMatch).toBeNull();
  });

  it("returns null rather than 0 for xG when no shot has a location", () => {
    const engine = createTeamStatisticsEngine(
      dataset({
        events: [ev({ event_type: "shot", outcome: "on_target", x_start: null, y_start: null })],
      }),
    );
    const s = engine.getTeamStatistics();
    expect(s.xg_for!.raw).toBeNull();
    expect(s.xg_against!.raw).toBeNull();
  });
});

describe("passing and progression", () => {
  it("mirrors the second half so progression is measured towards goal", () => {
    // Second half is tagged attacking left, so 60 → 30 IS forward progress.
    const engine = createTeamStatisticsEngine(
      dataset({
        events: [
          ev({
            period: "second_half",
            event_type: "pass",
            outcome: "successful",
            x_start: 60,
            y_start: 50,
            x_end: 30,
            y_end: 50,
          }),
        ],
      }),
    );
    expect(engine.getTeamStatistics().progressive_passes!.raw).toBe(1);
  });

  it("cannot measure progression without a tagged end point", () => {
    const engine = createTeamStatisticsEngine(
      dataset({
        events: [ev({ event_type: "pass", outcome: "successful", x_start: 20, x_end: null })],
      }),
    );
    const s = engine.getTeamStatistics();
    expect(s.progressive_passes!.raw).toBeNull();
    expect(s.progressive_pass_share!.raw).toBeNull();
  });

  it("keeps untagged results out of completion denominators", () => {
    const engine = createTeamStatisticsEngine(
      dataset({
        events: [
          ev({ event_type: "cross", outcome: "successful" }),
          ev({ event_type: "cross", outcome: "unsuccessful" }),
          ev({ event_type: "cross", outcome: "neutral" }),
        ],
      }),
    );
    const s = engine.getTeamStatistics();
    expect(s.crosses!.raw).toBe(3);
    expect(s.cross_completion!.raw).toBeCloseTo(50, 5);
  });
});

describe("defending, set pieces and goalkeeping", () => {
  it("uses the shared taxonomy for duels, tackles and clearances", () => {
    const engine = createTeamStatisticsEngine(
      dataset({
        events: [
          ev({ event_type: "tackle", outcome: "successful" }),
          ev({ event_type: "tackle", outcome: "unsuccessful" }),
          ev({ event_type: "clearance", outcome: "neutral" }),
          ev({ event_type: "duel", outcome: "successful" }),
          ev({ event_type: "aerial_duel", outcome: "unsuccessful" }),
        ],
      }),
    );
    const s = engine.getTeamStatistics();
    expect(s.tackles!.raw).toBe(2);
    expect(s.tackle_success_rate!.raw).toBeCloseTo(50, 5);
    expect(s.clearances!.raw).toBe(1);
    expect(s.duel_win_rate!.raw).toBeCloseTo(100, 5);
    expect(s.aerial_duel_win_rate!.raw).toBeCloseTo(0, 5);
    expect(s.defensive_actions!.raw).toBe(5);
  });

  it("reports saves and leaves the save rate unmeasurable without shots faced", () => {
    const engine = createTeamStatisticsEngine(
      dataset({ events: [ev({ event_type: "save", outcome: "successful" })] }),
    );
    const s = engine.getTeamStatistics();
    expect(s.saves!.raw).toBe(1);
    expect(s.shots_faced!.raw).toBeNull();
    expect(s.save_rate!.raw).toBeNull();
  });

  it("counts tagged set pieces only", () => {
    const engine = createTeamStatisticsEngine(
      dataset({
        events: [
          ev({ event_type: "corner_won", outcome: "neutral" }),
          ev({ event_type: "throw_in", outcome: "successful" }),
        ],
      }),
    );
    const s = engine.getTeamStatistics();
    expect(s.set_pieces!.raw).toBe(2);
    expect(s.corners_won!.raw).toBe(1);
    expect(s.corners_conceded!.raw).toBe(0);
  });
});

describe("rates and per-match breakdown", () => {
  it("per-90 uses real team minutes and never applies to a percentage", () => {
    const engine = createTeamStatisticsEngine(
      dataset({
        matches: [match({ id: "m1", duration_minutes: 45 })],
        events: [
          ev({ event_type: "pass", outcome: "successful" }),
          ev({ event_type: "pass", outcome: "unsuccessful" }),
        ],
      }),
    );
    const s = engine.getTeamStatistics();
    expect(s.total_passes!.per90).toBeCloseTo(4, 5);
    expect(s.pass_accuracy!.per90).toBeNull();
    expect(s.pass_accuracy!.raw).toBeCloseTo(50, 5);
  });

  it("gives one row per match for trends and comparison", () => {
    const engine = createTeamStatisticsEngine(
      dataset({
        matches: [
          match({ id: "m2", kickoff_at: "2026-02-01T00:00:00Z", score_own: 0, score_opponent: 1 }),
          match({ id: "m1", kickoff_at: "2026-01-01T00:00:00Z", score_own: 2, score_opponent: 1 }),
        ],
        events: [
          ev({ match_id: "m1", event_type: "shot", outcome: "on_target", x_start: 88, y_start: 50 }),
          ev({ match_id: "m2", event_type: "pass", outcome: "successful" }),
        ],
      }),
    );
    const rows = engine.getPerMatchStatistics(undefined, ["shots", "total_passes"]);
    expect(rows.map((r) => r.matchId)).toEqual(["m1", "m2"]);
    expect(rows[0]!.result).toBe("win");
    expect(rows[1]!.result).toBe("loss");
    expect(rows[0]!.stats.shots!.raw).toBe(1);
    expect(rows[1]!.stats.total_passes!.raw).toBe(1);
  });
});
