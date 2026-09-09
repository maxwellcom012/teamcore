// Scoring calculators: goals for/against, goal difference, clean sheets.
//
// These read directly from `matches.score_own` / `matches.score_opponent`.
// Scores are kept in sync with tagged events by the
// `trg_match_events_sync_score` database trigger (goal / own_goal /
// successful penalty events recompute the score automatically); matches
// without tagged goals keep their manually entered score. Abandoned
// matches are excluded from scoring aggregates.

import { registerTeamStatistic } from "../registry/statistic-registry";
import type {
  TeamStatisticContext,
  TeamStatisticMatchRow,
} from "../core/statistic-types";

function isScoredMatch(m: TeamStatisticMatchRow): boolean {
  if (m.abandoned) return false;
  return m.score_own != null && m.score_opponent != null;
}

function sumScores(ctx: TeamStatisticContext, side: "own" | "opponent"): number {
  let n = 0;
  for (const m of ctx.matches) {
    if (!isScoredMatch(m)) continue;
    n += (side === "own" ? m.score_own : m.score_opponent) as number;
  }
  return n;
}

registerTeamStatistic({
  id: "goals_for",
  label: "Goals For",
  category: "scoring",
  compute: (ctx) => sumScores(ctx, "own"),
});

registerTeamStatistic({
  id: "goals_against",
  label: "Goals Against",
  category: "scoring",
  compute: (ctx) => sumScores(ctx, "opponent"),
});

registerTeamStatistic({
  id: "goal_difference",
  label: "Goal Difference",
  category: "scoring",
  compute: (ctx) => sumScores(ctx, "own") - sumScores(ctx, "opponent"),
});

registerTeamStatistic({
  id: "clean_sheets",
  label: "Clean Sheets",
  category: "defensive",
  compute: (ctx) => {
    let n = 0;
    for (const m of ctx.matches) {
      if (!isScoredMatch(m)) continue;
      if ((m.score_opponent as number) === 0) n++;
    }
    return n;
  },
});

registerTeamStatistic({
  id: "scoring_matches",
  label: "Scoring Matches",
  category: "scoring",
  perMatch: false,
  description: "Matches with a final score on record in which we scored at least once.",
  compute: (ctx) =>
    ctx.matches.filter((m) => isScoredMatch(m) && (m.score_own as number) > 0).length,
});

registerTeamStatistic({
  id: "failed_to_score",
  label: "Failed To Score",
  category: "scoring",
  perMatch: false,
  compute: (ctx) =>
    ctx.matches.filter((m) => isScoredMatch(m) && (m.score_own as number) === 0).length,
});
