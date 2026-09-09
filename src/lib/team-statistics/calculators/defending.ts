// Defensive detail: defensive actions, tackles, clearances, blocks, duels.
//
// Recoveries, interceptions, won tackles and losses already live in
// `actions.ts` through the canonical `recoveryTotals`; this module only adds
// the families that were missing, using the same shared taxonomy so a duel is
// a duel everywhere in the app.

import { recoveryTotals } from "@/lib/matches/action-taxonomy";
import { registerTeamStatistic } from "../registry/statistic-registry";
import { countSuccessful, countType, ofType, ownEvents, ratio } from "./_helpers";

registerTeamStatistic({
  id: "defensive_actions",
  label: "Defensive Actions",
  category: "defensive",
  description:
    "Tackles, interceptions, clearances, blocks, duels, aerial duels and tagged regains.",
  compute: (ctx) => recoveryTotals(ownEvents(ctx.events)).defensiveActions,
});

registerTeamStatistic({
  id: "tackles",
  label: "Tackles",
  category: "defensive",
  compute: (ctx) => recoveryTotals(ownEvents(ctx.events)).tackleAttempts,
});

registerTeamStatistic({
  id: "tackle_success_rate",
  label: "Tackle Success Rate",
  category: "defensive",
  unit: "%",
  perMatch: false,
  compute: (ctx) => {
    const t = recoveryTotals(ownEvents(ctx.events));
    return ratio(t.tacklesWon, t.tackleAttempts);
  },
});

registerTeamStatistic({
  id: "clearances",
  label: "Clearances",
  category: "defensive",
  compute: (ctx) => countType(ownEvents(ctx.events), "clearance"),
});

registerTeamStatistic({
  id: "blocks",
  label: "Blocks",
  category: "defensive",
  compute: (ctx) => countType(ownEvents(ctx.events), "block"),
});

registerTeamStatistic({
  id: "duels",
  label: "Duels",
  category: "defensive",
  compute: (ctx) => countType(ownEvents(ctx.events), "duel"),
});

registerTeamStatistic({
  id: "duels_won",
  label: "Duels Won",
  category: "defensive",
  compute: (ctx) => countSuccessful(ownEvents(ctx.events), "duel"),
});

registerTeamStatistic({
  id: "duel_win_rate",
  label: "Duel Win Rate",
  category: "defensive",
  unit: "%",
  perMatch: false,
  compute: (ctx) => {
    const decided = ofType(ownEvents(ctx.events), "duel").filter(
      (e) => e.outcome === "successful" || e.outcome === "unsuccessful",
    );
    return ratio(
      decided.filter((e) => e.outcome === "successful").length,
      decided.length,
    );
  },
});

registerTeamStatistic({
  id: "aerial_duels",
  label: "Aerial Duels",
  category: "defensive",
  compute: (ctx) => countType(ownEvents(ctx.events), "aerial_duel"),
});

registerTeamStatistic({
  id: "aerial_duels_won",
  label: "Aerial Duels Won",
  category: "defensive",
  compute: (ctx) => countSuccessful(ownEvents(ctx.events), "aerial_duel"),
});

registerTeamStatistic({
  id: "aerial_duel_win_rate",
  label: "Aerial Duel Win Rate",
  category: "defensive",
  unit: "%",
  perMatch: false,
  compute: (ctx) => {
    const decided = ofType(ownEvents(ctx.events), "aerial_duel").filter(
      (e) => e.outcome === "successful" || e.outcome === "unsuccessful",
    );
    return ratio(
      decided.filter((e) => e.outcome === "successful").length,
      decided.length,
    );
  },
});

registerTeamStatistic({
  id: "fouls_committed",
  label: "Fouls Committed",
  category: "defensive",
  compute: (ctx) => countType(ownEvents(ctx.events), "foul_committed"),
});
