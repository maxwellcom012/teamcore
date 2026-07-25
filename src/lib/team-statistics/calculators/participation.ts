// Participation & result calculators: matches, wins, draws, losses, win %.
//
// A match counts toward W/D/L only when it has recorded scores AND was not
// abandoned. This mirrors real-world statistical conventions.

import { registerTeamStatistic } from "../registry/statistic-registry";
import type {
  TeamStatisticContext,
  TeamStatisticMatchRow,
} from "../core/statistic-types";

function isResultMatch(m: TeamStatisticMatchRow): boolean {
  if (m.abandoned) return false;
  return m.score_own != null && m.score_opponent != null;
}

function countResult(
  ctx: TeamStatisticContext,
  kind: "win" | "draw" | "loss",
): number {
  let n = 0;
  for (const m of ctx.matches) {
    if (!isResultMatch(m)) continue;
    const own = m.score_own as number;
    const opp = m.score_opponent as number;
    if (kind === "win" && own > opp) n++;
    else if (kind === "draw" && own === opp) n++;
    else if (kind === "loss" && own < opp) n++;
  }
  return n;
}

registerTeamStatistic({
  id: "matches",
  label: "Matches",
  category: "participation",
  perMatch: false,
  compute: (ctx) => ctx.totalMatches,
});

registerTeamStatistic({
  id: "wins",
  label: "Wins",
  category: "participation",
  perMatch: false,
  compute: (ctx) => countResult(ctx, "win"),
});

registerTeamStatistic({
  id: "draws",
  label: "Draws",
  category: "participation",
  perMatch: false,
  compute: (ctx) => countResult(ctx, "draw"),
});

registerTeamStatistic({
  id: "losses",
  label: "Losses",
  category: "participation",
  perMatch: false,
  compute: (ctx) => countResult(ctx, "loss"),
});

registerTeamStatistic({
  id: "win_percentage",
  label: "Win Percentage",
  category: "participation",
  perMatch: false,
  unit: "%",
  compute: (ctx) => {
    let played = 0;
    let wins = 0;
    for (const m of ctx.matches) {
      if (!isResultMatch(m)) continue;
      played++;
      if ((m.score_own as number) > (m.score_opponent as number)) wins++;
    }
    return played === 0 ? 0 : (wins * 100) / played;
  },
});
