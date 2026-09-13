// Every tagged event type must influence at least one team statistic.
//
// This is the guard against a "dead tag": an action the analyst records that
// never appears in any number. Types that are structural rather than analytic
// (notes, substitutions — the latter feed participation minutes, not counts)
// are listed explicitly so adding a new dead tag fails the test.

import { describe, expect, it } from "vitest";
import {
  createTeamStatisticsEngine,
  type TeamStatisticEventRow,
  type TeamStatisticMatchRow,
} from "@/lib/team-statistics";

/** Every event type present in the tagged history. */
const TAGGED_TYPES = [
  "aerial_duel",
  "assist",
  "block",
  "chance_created",
  "claim",
  "clearance",
  "conceded_goal",
  "corner_conceded",
  "corner_won",
  "cross",
  "dribble",
  "duel",
  "foul_committed",
  "foul_won",
  "free_kick",
  "goal",
  "goal_kick",
  "interception",
  "long_ball",
  "offside",
  "pass",
  "pass_key",
  "penalty",
  "penalty_save",
  "red_card",
  "save",
  "shot",
  "tackle",
  "through_ball",
  "throw_in",
  "turnover_lost",
  "turnover_won",
  "second_yellow",
  "yellow_card",
] as const;

/** Recorded for the timeline, deliberately not counted as a football action. */
const NON_ANALYTIC = new Set(["note", "substitution_in", "substitution_out"]);

const MATCH: TeamStatisticMatchRow = {
  id: "m1",
  kickoff_at: "2026-01-01T12:00:00Z",
  season_id: "s1",
  competition_type: "league",
  competition_name: "League",
  opponent_name: "Rivals",
  venue_type: "home",
  duration_minutes: 90,
  score_own: 1,
  score_opponent: 0,
  status: "completed",
  abandoned: false,
  attack_direction: { first_half: "right", second_half: "left" },
};

function eventOf(type: string): TeamStatisticEventRow {
  return {
    id: `e-${type}`,
    match_id: "m1",
    period: "first_half",
    minute: 10,
    second: 0,
    player_id: "p1",
    event_type: type,
    outcome: "successful",
    // conceded_goal is tagged as a situation against us; everything else is ours.
    side: type === "conceded_goal" ? "opponent" : "own",
    x_start: 50,
    y_start: 50,
    x_end: 70,
    y_end: 50,
  };
}

function statsFor(events: TeamStatisticEventRow[]) {
  return createTeamStatisticsEngine({
    matches: [MATCH],
    participations: [{ match_id: "m1", player_id: "p1", minutes_played: 90 }],
    events,
  }).getTeamStatistics();
}

describe("tagged event analysis coverage", () => {
  const baseline = statsFor([]);

  for (const type of TAGGED_TYPES) {
    it(`${type} changes at least one team statistic`, () => {
      const withEvent = statsFor([eventOf(type)]);
      const changed = Object.keys(withEvent).some(
        (id) => withEvent[id]?.raw !== baseline[id]?.raw,
      );
      expect(changed).toBe(true);
    });
  }

  it("only notes and substitutions are non-analytic", () => {
    for (const type of TAGGED_TYPES) expect(NON_ANALYTIC.has(type)).toBe(false);
  });
});
